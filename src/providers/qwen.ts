import { createAlibaba } from '@ai-sdk/alibaba';
import type { LanguageModelUsage } from 'ai';
import { z } from 'zod';
import { normalizeUsage } from '../accounting.js';
import { tokenCount } from './embedding-http.js';
import type { ProviderAdapter } from '../types.js';
import { reasoningBudget } from '../validation.js';
import { providerModels, settings, type ProviderSettings } from './shared.js';

const preserveThinkingModels = new Set([
  'qwen4-max', 'qwen4-max-preview', 'qwen4.0-max-preview',
  'qwen3.8-max', 'qwen3.8-max-0902', 'qwen3.8-max-2026-09-02', 'qwen3.8-flash', 'qwen3.8-omni-flash',
]);

const cacheDetails = z.object({ prompt_tokens_details: z.object({
  cache_type: z.string().nullish(),
  cache_creation: z.object({
    ephemeral_5m_input_tokens: tokenCount,
    ephemeral_1h_input_tokens: tokenCount,
  }).nullish(),
}).nullish() });

function qwenUsage(usage: LanguageModelUsage) {
  const normalized = normalizeUsage(usage);
  const details = cacheDetails.safeParse(usage.raw).data?.prompt_tokens_details;
  if (!details) return normalized;
  const explicitCachedInputTokens = details.cache_type ? normalized.cachedInputTokens : 0;
  const writes = details.cache_creation;
  if (writes && writes.ephemeral_5m_input_tokens + writes.ephemeral_1h_input_tokens !== normalized.cacheWriteTokens) {
    return { ...normalized, explicitCachedInputTokens, cacheWriteTokens: undefined };
  }
  return { ...normalized, explicitCachedInputTokens, cacheWrite1hTokens: writes?.ephemeral_1h_input_tokens ?? 0 };
}

/** Alibaba Cloud Model Studio Chat Completions using DashScope credentials. */
export function qwenAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  return {
    id: 'qwen',
    models: providerModels('qwen'),
    resolveModel: (id, context) => createAlibaba({ ...config, fetch: config.fetch ?? context.fetch })(id),
    normalizeUsage: qwenUsage,
    resolveOptions: (id, reasoning, caps, operation) => {
      const reasoningDisabled = reasoning?.effort === 'none'
        || (operation.structuredOutput && caps.structuredOutputWithReasoning === false)
        || (!operation.streaming && caps.reasoning?.streamOnly);
      const alibaba = {
        ...(reasoningDisabled ? { enableThinking: false, thinkingBudget: undefined }
          : reasoning ? { enableThinking: caps.reasoning?.efforts.includes('none') ? true : undefined, thinkingBudget: reasoningBudget(reasoning) } : {}),
        ...(preserveThinkingModels.has(id) ? { preserveThinking: true } : {}),
      };
      return { alibaba };
    },
  };
}
export type { ProviderSettings } from './shared.js';
