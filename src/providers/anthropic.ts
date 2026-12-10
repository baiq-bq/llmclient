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

function anthropicUsage(usage: LanguageModelUsage) {
  const normalized = normalizeUsage(usage);
  const parsed = cacheCreation.safeParse(usage.raw);
  const details = parsed.data?.cache_creation;
  if ((!parsed.success && usage.raw != null) || (details &&
      details.ephemeral_5m_input_tokens + details.ephemeral_1h_input_tokens !== normalized.cacheWriteTokens)) {
    return { ...normalized, cacheWriteTokens: undefined };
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
    resolveOptions: (_, reasoning, caps) => reasoningOptions('anthropic', reasoning, caps),
  };
}
export type { ProviderSettings } from './shared.js';
