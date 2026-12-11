import { createAnthropic } from '@ai-sdk/anthropic';
import type { LanguageModelUsage } from 'ai';
import { z } from 'zod';
import { normalizeUsage } from '../accounting.js';
import { tokenCount } from './embedding-http.js';
import type { ProviderAdapter } from '../types.js';
import { providerModels, reasoningOptions, settings, type ProviderSettings } from './shared.js';

const cacheCreation = z.object({ cache_creation: z.object({
  ephemeral_5m_input_tokens: tokenCount,
  ephemeral_1h_input_tokens: tokenCount,
}).nullish() });
const billingUsage = z.object({
  speed: z.enum(['standard', 'fast']).nullish(),
  inference_geo: z.enum(['global', 'us']).nullish(),
});
const fastModels = new Set(['claude-fable-5-2', 'claude-mythos-5-2', 'claude-opus-5-5', 'claude-opus-5']);

function anthropicUsage(usage: LanguageModelUsage) {
  const normalized = normalizeUsage(usage);
  const parsed = cacheCreation.safeParse(usage.raw);
  const details = parsed.data?.cache_creation;
  if ((!parsed.success && usage.raw != null) || (details &&
      details.ephemeral_5m_input_tokens + details.ephemeral_1h_input_tokens !== normalized.cacheWriteTokens)) {
    return { ...normalized, cacheWriteUnclassifiedTokens: normalized.cacheWriteTokens };
  }
  return normalized.cacheWriteTokens === undefined ? normalized : {
    ...normalized, cacheWrite1hTokens: details?.ephemeral_1h_input_tokens ?? 0,
  };
}

export function anthropicAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  return { id: 'anthropic', models: providerModels('anthropic'),
    resolveModel: (id, context) => createAnthropic({ ...config, fetch: config.fetch ?? context.fetch })(id),
    normalizeUsage: anthropicUsage,
    resolveTokenPricing: (id, { usage, providerOptions }) => {
      const options = providerOptions.anthropic;
      const served = billingUsage.safeParse(usage?.raw).data;
      const fast = served?.speed === 'fast';
      const us = (served?.inference_geo ?? options?.inferenceGeo) === 'us';
      if (options?.fallbacks !== undefined) return { tier: 'fallback', multiplier: null };
      if ((fast && !fastModels.has(id)) || (options?.speed === 'fast' && !served?.speed)) {
        return { tier: 'fast', multiplier: null };
      }
      if (us && !id.includes('haiku-4-5')) {
        return { tier: fast ? 'fast-us' : 'us', multiplier: fast ? 2.2 : 1.1 };
      }
      return fast ? { tier: 'fast', multiplier: 2 } : undefined;
    },
    resolveOptions: (_, reasoning, caps) => reasoningOptions('anthropic', reasoning, caps),
  };
}
export type { ProviderSettings } from './shared.js';
