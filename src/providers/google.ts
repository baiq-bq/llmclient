import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { LanguageModelUsage } from 'ai';
import { z } from 'zod';
import { normalizeUsage } from '../accounting.js';
import { defaultPricing, imageModelCatalog } from '../catalog.js';
import type { ProviderAdapter, TokenPricingContext } from '../types.js';
import { providerModels, reasoningOptions, settings, type ProviderSettings } from './shared.js';
import { tokenCount } from './embedding-http.js';

const embeddingUsage = z.object({ usageMetadata: z.object({ promptTokenCount: tokenCount }) });
const serviceMetadata = z.object({ serviceTier: z.string() });
const geminiUsage = z.object({
  promptTokenCount: tokenCount.nullish(),
  candidatesTokenCount: tokenCount.nullish(),
  totalTokenCount: tokenCount.nullish(),
});
const flashPriceChange = new Set(['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash']);
const tieredModels = new Set([
  ...flashPriceChange, 'gemini-4-carbon', 'gemini-4-argon', 'gemini-4-neon', 'gemini-4-hydrogen',
  'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-pro-preview', 'gemini-3-flash-preview',
]);
// Google publishes a date without a time zone. Leave the transition window unpriced.
const earliestFlashIncrease = Date.parse('2026-12-31T10:00:00Z');
const latestFlashIncrease = Date.parse('2027-01-01T12:00:00Z');

const earliestPaidWrites = Date.parse('2027-01-11T10:00:00Z');
const latestPaidWrites = Date.parse('2027-01-12T12:00:00Z');

function googleUsage(usage: LanguageModelUsage, _metadata?: unknown, _options?: unknown, pricing?: TokenPricingContext) {
  const raw = geminiUsage.safeParse(usage.raw).data;
  if (!raw) return {};
  const normalized = normalizeUsage(usage);
  const writes = pricing?.cacheWriteRate === undefined ? 0 : normalized.cacheWriteTokens;
  const cached = normalized.cachedInputTokens;
  const input = raw.promptTokenCount == null ? undefined : normalized.inputTokens;
  return {
    ...normalized,
    totalTokens: raw.totalTokenCount ?? (raw.promptTokenCount != null && raw.candidatesTokenCount != null ? normalized.totalTokens : undefined),
    inputTokens: input, cacheWriteTokens: writes,
    uncachedInputTokens: input !== undefined && cached !== undefined && writes !== undefined ? input - cached - writes : undefined,
    outputTokens: raw.candidatesTokenCount == null ? undefined : normalized.outputTokens,
  };
}

const resolveTokenPricing: NonNullable<ProviderAdapter['resolveTokenPricing']> =
  (model, { providerMetadata, providerOptions, startedAt, finishedAt }): TokenPricingContext | undefined => {
    const served = serviceMetadata.safeParse(providerMetadata?.google).data?.serviceTier.toLowerCase();
    const requested = providerOptions.google?.serviceTier;
    const tier = served ?? (typeof requested === 'string' ? requested : 'standard');
    const scheduled = flashPriceChange.has(model) && finishedAt >= earliestFlashIncrease;
    const change = scheduled && startedAt >= latestFlashIncrease ? 2 : 1;
    if (scheduled && change === 1) return { tier, multiplier: null };
    if (tier === 'standard' || tier === 'default') return change === 1 ? undefined : { tier: 'standard', multiplier: change };
    if (!served || !tieredModels.has(model)) return { tier, multiplier: null };
    if (tier === 'flex') {
      const cachedInputMultiplier = model === 'gemini-3.5-flash-lite' ? 2 / 3
        : model === 'gemini-3.1-pro-preview' || model === 'gemini-3-flash-preview' ? 1 : 0.5 * change;
      return { tier, multiplier: 0.5 * change, cachedInputMultiplier };
    }
    if (tier === 'priority') return { tier, multiplier: 1.8 * change,
      cachedInputMultiplier: model === 'gemini-3.5-flash-lite' ? 5 / 3 : 1.8 * change };
    return { tier, multiplier: null };
  };
export function googleAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  return { id: 'google', imageModels: Object.fromEntries(Object.entries(imageModelCatalog).filter(([id]) => id.startsWith('google:')).map(([id, def]) => [id.slice('google:'.length), structuredClone(def)])),
    resolveImageModel: (id, context) => createGoogleGenerativeAI({ ...config, fetch: config.fetch ?? context.fetch }).image(id), models: providerModels('google'),
    resolveModel: (id, context) => createGoogleGenerativeAI({ ...config, fetch: config.fetch ?? context.fetch })(id),
    async embedText(id, { values, dimensions, inputType, signal }, context) {
      const model = createGoogleGenerativeAI({ ...config, fetch: config.fetch ?? context.fetch }).embeddingModel(id);
      const taskType = inputType === 'query' ? 'RETRIEVAL_QUERY' : inputType === 'document' ? 'RETRIEVAL_DOCUMENT' : undefined;
      const result = await model.doEmbed({ values, abortSignal: signal, providerOptions: { google: { outputDimensionality: dimensions, taskType } } });
      const usage = embeddingUsage.safeParse(result.response?.body);
      return { embeddings: result.embeddings, inputTokens: result.usage?.tokens ?? usage.data?.usageMetadata.promptTokenCount };
    },
    resolveOptions: (_, reasoning, caps) => reasoningOptions('google', reasoning, caps), normalizeUsage: googleUsage,
    resolveTokenPricing(model, context) {
      const tier = resolveTokenPricing(model, context);
      if (!model.startsWith('gemini-4-') || context.finishedAt < earliestPaidWrites) return tier;
      const base = defaultPricing[`google:${model}`]?.rates.input;
      return {
        ...(tier ?? { tier: 'standard', multiplier: 1 }),
        cacheWriteRate: base !== undefined && context.startedAt >= latestPaidWrites ? base * 1.25 : null,
      };
    },
  };
}
export type { ProviderSettings } from './shared.js';
