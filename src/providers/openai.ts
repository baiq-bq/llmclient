import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import type { LanguageModelUsage } from 'ai';
import { normalizeUsage } from '../accounting.js';
import { imageModelCatalog } from '../catalog.js';
import type { ProviderAdapter } from '../types.js';
import { providerModels, reasoningOptions, settings, type ProviderSettings } from './shared.js';
import { orderedVectors, tokenCount } from './embedding-http.js';

const responseIndices = z.object({ data: z.array(z.object({ index: tokenCount })) });
const cacheWriteDetails = z.object({
  input_tokens_details: z.object({ cache_write_tokens_details: z.object({
    ttl_30m_tokens: tokenCount,
    ttl_12h_tokens: tokenCount,
  }).nullish() }).nullish(),
});

function openaiUsage(usage: LanguageModelUsage) {
  const normalized = normalizeUsage(usage);
  const parsed = cacheWriteDetails.safeParse(usage.raw);
  const details = parsed.data?.input_tokens_details?.cache_write_tokens_details;
  if (!parsed.success && usage.raw != null) return { ...normalized, cacheWriteTokens: undefined };
  if (!details) {
    // Older Responses payloads only include the total, and may omit it when there are no writes.
    return normalized.inputTokens === undefined ? normalized : {
      ...normalized, cacheWriteTokens: normalized.cacheWriteTokens ?? 0, cacheWrite12hTokens: 0,
    };
  }
  const totalWrites = details.ttl_30m_tokens + details.ttl_12h_tokens;
  if (normalized.cacheWriteTokens !== undefined && normalized.cacheWriteTokens !== totalWrites) {
    return { ...normalized, cacheWriteTokens: undefined };
  }
  const uncachedInputTokens = normalized.inputTokens === undefined || normalized.cachedInputTokens === undefined
    ? undefined : normalized.inputTokens - normalized.cachedInputTokens - totalWrites;
  return { ...normalized, cacheWriteTokens: totalWrites, cacheWrite12hTokens: details.ttl_12h_tokens, uncachedInputTokens };
}

export function openaiAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  return { id: 'openai', imageModels: Object.fromEntries(Object.entries(imageModelCatalog).filter(([id]) => id.startsWith('openai:')).map(([id, def]) => [id.slice('openai:'.length), structuredClone(def)])),
    resolveImageModel: (id, context) => createOpenAI({ ...config, fetch: config.fetch ?? context.fetch }).image(id), models: providerModels('openai'),
    resolveModel: (id, context) => createOpenAI({ ...config, fetch: config.fetch ?? context.fetch }).responses(id),
    normalizeUsage: openaiUsage,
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
