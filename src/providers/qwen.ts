import { createAlibaba } from '@ai-sdk/alibaba';
import type { LanguageModelUsage } from 'ai';
import { z } from 'zod';
import { normalizeUsage } from '../accounting.js';
import { tokenCount } from './embedding-http.js';
import type { ProviderAdapter, ProviderOptions } from '../types.js';
import { reasoningBudget } from '../validation.js';
import { providerModels, settings, type ProviderSettings } from './shared.js';

const preserveThinkingModels = new Set([
  'qwen4-max', 'qwen4-max-preview', 'qwen4.0-max-preview',
  'qwen3.8-max', 'qwen3.8-max-0902', 'qwen3.8-max-2026-09-02', 'qwen3.8-flash', 'qwen3.8-omni-flash',
]);

const cacheDetails = z.object({ prompt_tokens_details: z.object({
  cache_type: z.string().nullish(),
  cache_creation_input_tokens: tokenCount.nullish(),
  cache_write_tokens: tokenCount.nullish(),
  cache_creation: z.object({
    ephemeral_5m_input_tokens: tokenCount,
    ephemeral_1h_input_tokens: tokenCount,
  }).nullish(),
}).nullish() });

function qwenUsage(usage: LanguageModelUsage, _metadata?: unknown, options?: ProviderOptions) {
  if (usage.raw == null) return {};
  const normalized = normalizeUsage(usage);
  const thinking = options?.alibaba?.enableThinking ?? (
    (normalized.reasoningTokens ?? 0) > 0 || (typeof options?.alibaba?.reasoningEffort === 'string' && options.alibaba.reasoningEffort !== 'none')
  );
  const thinkingOutputTokens = thinking ? normalized.outputTokens : 0;
  const details = cacheDetails.safeParse(usage.raw).data?.prompt_tokens_details;
  if (!details) return { ...normalized, thinkingOutputTokens };
  const explicitCachedInputTokens = details.cache_type ? normalized.cachedInputTokens : 0;
  const writes = details.cache_creation;
  const breakdown = writes ? writes.ephemeral_5m_input_tokens + writes.ephemeral_1h_input_tokens : undefined;
  const reported = details.cache_creation_input_tokens ?? details.cache_write_tokens;
  const cacheWriteTokens = reported ?? breakdown ?? normalized.cacheWriteTokens;
  if ((breakdown !== undefined && breakdown !== cacheWriteTokens) ||
      (details.cache_creation_input_tokens != null && details.cache_write_tokens != null && details.cache_creation_input_tokens !== details.cache_write_tokens)) {
    return { ...normalized, thinkingOutputTokens, explicitCachedInputTokens, uncachedInputTokens: undefined, cacheWriteTokens: undefined };
  }
  const uncached = normalized.inputTokens !== undefined && normalized.cachedInputTokens !== undefined && cacheWriteTokens !== undefined
    ? normalized.inputTokens - normalized.cachedInputTokens - cacheWriteTokens : undefined;
  return { ...normalized, thinkingOutputTokens, explicitCachedInputTokens, cacheWriteTokens,
    uncachedInputTokens: uncached !== undefined && uncached >= 0 ? uncached : undefined, cacheWrite1hTokens: writes?.ephemeral_1h_input_tokens ?? 0,
    ...(!writes && cacheRequest.safeParse(options?.alibaba).data?.promptCacheOptions?.ttl === '1h'
      ? { cacheWriteUnclassifiedTokens: cacheWriteTokens } : {}),
  };
}

const cacheRequest = z.object({ promptCacheOptions: z.object({ ttl: z.string() }).optional() });

/** Alibaba Cloud Model Studio Chat Completions using DashScope credentials. */
export function qwenAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  const singaporePricing = config.baseURL === undefined || new URL(config.baseURL).hostname === 'dashscope-intl.aliyuncs.com';
  return {
    id: 'qwen',
    models: providerModels('qwen'),
    resolveModel: (id, context) => createAlibaba({ ...config, fetch: config.fetch ?? context.fetch })(id),
    normalizeUsage: qwenUsage,
    resolveTokenPricing: () => singaporePricing ? undefined : { tier: 'regional-or-plan', multiplier: null },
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
