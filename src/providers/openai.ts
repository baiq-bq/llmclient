import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import type { LanguageModelUsage } from 'ai';
import { normalizeUsage } from '../accounting.js';
import { imageModelCatalog } from '../catalog.js';
import type { ProviderAdapter, ProviderOptions, TokenPricingContext } from '../types.js';
import { providerModels, reasoningOptions, settings, type ProviderSettings } from './shared.js';
import { orderedVectors, tokenCount } from './embedding-http.js';

const responseIndices = z.object({ data: z.array(z.object({ index: tokenCount })) });
const serviceMetadata = z.object({ serviceTier: z.string() });
const ultrafastPromoModels = new Set(['gpt-6.2-astra', 'gpt-6.2-sol']);
const fastModels = new Set([...ultrafastPromoModels, 'gpt-6.3-astra']);
const flexModels = new Set(['gpt-6-astra', 'gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-6-luna']);
const regionalHosts = new Set(['eu.api.openai.com', 'us.api.openai.com']);
const ultrafastPriceChange = Date.parse('2027-03-01T08:00:00Z');

const resolveTokenPricing: NonNullable<ProviderAdapter['resolveTokenPricing']> =
  (model, { providerMetadata, providerOptions, startedAt, finishedAt }): TokenPricingContext | undefined => {
    const served = serviceMetadata.safeParse(providerMetadata?.openai).data?.serviceTier;
    const requested = providerOptions.openai?.serviceTier;
    if (served === 'default' || served === 'standard' || (!served && (requested === undefined || requested === 'default'))) return undefined;
    const pricedModel = fastModels.has(model) || flexModels.has(model);
    if (!pricedModel || !served) return { tier: typeof requested === 'string' ? requested : 'unverified', multiplier: null };
    if (served === 'fast' || served === 'priority') return { tier: 'fast', multiplier: 2 };
    if (served === 'flex' && flexModels.has(model)) return { tier: 'flex', multiplier: 0.5 };
    if (served === 'ultrafast') {
      if (model === 'gpt-6-astra' || model === 'gpt-6.1-sol') return { tier: served, multiplier: 6 };
      if (ultrafastPromoModels.has(model)) {
        const promotional = startedAt < ultrafastPriceChange;
        const changedDuringCall = promotional && finishedAt >= ultrafastPriceChange;
        return { tier: served, multiplier: changedDuringCall ? null : promotional ? 3 : 6 };
      }
    }
    return { tier: served, multiplier: null };
  };
const cacheWriteDetails = z.object({
  input_tokens_details: z.object({ cache_write_tokens_details: z.object({
    ttl_30m_tokens: tokenCount,
    ttl_12h_tokens: tokenCount,
  }).nullish() }).nullish(),
});

const cacheRequest = z.object({ promptCacheOptions: z.object({ ttl: z.string().optional(), mode: z.string().optional() }) });

function openaiUsage(usage: LanguageModelUsage, _metadata?: unknown, options?: ProviderOptions) {
  const normalized = normalizeUsage(usage);
  const parsed = cacheWriteDetails.safeParse(usage.raw);
  const details = parsed.data?.input_tokens_details?.cache_write_tokens_details;
  if (!parsed.success && usage.raw != null) return {
    ...normalized, cacheWriteUnclassifiedTokens: normalized.cacheWriteTokens,
    ...(normalized.cacheWriteTokens === undefined ? { uncachedInputTokens: undefined } : {}),
  };
  if (!details) {
    const configured = cacheRequest.safeParse(options?.openai).data?.promptCacheOptions;
    if (configured?.ttl === '12h' || configured?.mode === 'explicit') {
      return { ...normalized, cacheWriteUnclassifiedTokens: normalized.cacheWriteTokens,
        ...(normalized.cacheWriteTokens === undefined ? { uncachedInputTokens: undefined } : {}) };
    }
    return normalized.inputTokens === undefined ? normalized : {
      ...normalized, cacheWriteTokens: normalized.cacheWriteTokens ?? 0, cacheWrite12hTokens: 0,
    };
  }
  const totalWrites = details.ttl_30m_tokens + details.ttl_12h_tokens;
  if (normalized.cacheWriteTokens !== undefined && normalized.cacheWriteTokens !== totalWrites) {
    return { ...normalized, cacheWriteUnclassifiedTokens: normalized.cacheWriteTokens };
  }
  const uncachedInputTokens = normalized.inputTokens === undefined || normalized.cachedInputTokens === undefined
    ? undefined : normalized.inputTokens - normalized.cachedInputTokens - totalWrites;
  return { ...normalized, cacheWriteTokens: totalWrites, cacheWrite12hTokens: details.ttl_12h_tokens, uncachedInputTokens };
}

export function openaiAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  const regional = config.baseURL !== undefined && regionalHosts.has(new URL(config.baseURL).hostname);
  return { id: 'openai', imageModels: Object.fromEntries(Object.entries(imageModelCatalog).filter(([id]) => id.startsWith('openai:')).map(([id, def]) => [id.slice('openai:'.length), structuredClone(def)])),
    resolveImageModel: (id, context) => createOpenAI({ ...config, fetch: config.fetch ?? context.fetch }).image(id), models: providerModels('openai'),
    resolveModel: (id, context) => createOpenAI({ ...config, fetch: config.fetch ?? context.fetch }).responses(id),
    normalizeUsage: openaiUsage,
    resolveTokenPricing: (id, context) => {
      const tier = fastModels.has(id) || flexModels.has(id) ? resolveTokenPricing(id, context) : undefined;
      if (!regional || (!fastModels.has(id) && !flexModels.has(id) && !id.startsWith('gpt-image-2.'))) return tier;
      return {
        tier: tier ? `${tier.tier}-regional` : 'regional',
        multiplier: tier?.multiplier === null ? null : (tier?.multiplier ?? 1) * 1.1,
      };
    },
    async embedText(id, { values, dimensions, signal }, context) {
      const model = createOpenAI({ ...config, fetch: config.fetch ?? context.fetch }).embeddingModel(id);
      const result = await model.doEmbed({ values, abortSignal: signal, providerOptions: { openai: { dimensions } } });
      const indices = responseIndices.safeParse(result.response?.body);
      const embeddings = indices.success
        ? orderedVectors(indices.data.data.map(({ index }, i) => ({ index, embedding: result.embeddings[i]! })), values.length)
        : [];
      return { embeddings, inputTokens: result.usage?.tokens };
    },
    resolveOptions: (_, reasoning, caps) => ({ openai: { ...reasoningOptions('openai', reasoning, caps).openai, passThroughUnsupportedFiles: true } }),
  };
}
export type { ProviderSettings } from './shared.js';
