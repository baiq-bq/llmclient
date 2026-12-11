import { createMoonshotAI } from '@ai-sdk/moonshotai';
import type { LanguageModelUsage } from 'ai';
import { z } from 'zod';
import { tokenCount } from './embedding-http.js';
import type { ProviderAdapter, ProviderOptions, Usage } from '../types.js';
import { providerModels, settings, type ProviderSettings } from './shared.js';

/** Direct Moonshot Chat Completions; preserves reasoning_content across tool steps. */
export function kimiAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  return {
    id: 'kimi', models: providerModels('kimi'),
    resolveModel: (id, context) => createMoonshotAI({ ...config, fetch: config.fetch ?? context.fetch })(id),
    resolveOptions: (_, reasoning): ProviderOptions => !reasoning ? {} : { moonshotai: { reasoningEffort: reasoning.effort } },
    normalizeUsage: kimiUsage,
  };
}

const cacheWriteDetails = z.object({ cacheWriteTokens: z.object({ ttl5m: tokenCount, ttl1h: tokenCount }).optional() });

/** Read raw counters: the SDK substitutes zeros for several missing fields. */
function kimiUsage(usage: LanguageModelUsage, providerMetadata?: Readonly<Record<string, unknown>>, options?: ProviderOptions): Usage {
  const raw = usage.raw;
  const count = (value: unknown): number | undefined => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const detail = (value: unknown, key: string): unknown => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
  const inputTokens = count(raw?.prompt_tokens);
  const outputTokens = count(raw?.completion_tokens);
  const cachedInputTokens = count(raw?.cached_tokens ?? detail(raw?.prompt_tokens_details, 'cached_tokens'));
  const reportedWrites = count(detail(raw?.prompt_tokens_details, 'cache_write_tokens'));
  const writesByTtl = cacheWriteDetails.safeParse(providerMetadata?.moonshotai).data?.cacheWriteTokens;
  const headerWrites = writesByTtl ? writesByTtl.ttl5m + writesByTtl.ttl1h : undefined;
  const consistent = headerWrites === undefined || reportedWrites === undefined || headerWrites === reportedWrites;
  const cacheWriteTokens = consistent ? headerWrites ?? reportedWrites : reportedWrites;
  const customRetention = z.object({ promptCacheOptions: z.object({ ttl: z.literal('1h') }) }).safeParse(options?.moonshotai).success;
  return {
    inputTokens, outputTokens, cachedInputTokens, cacheWriteTokens,
    ...(consistent && writesByTtl ? { cacheWrite1hTokens: writesByTtl.ttl1h } : {}),
    ...(!consistent || (!writesByTtl && customRetention) ? { cacheWriteUnclassifiedTokens: cacheWriteTokens } : {}),
    uncachedInputTokens: inputTokens !== undefined && cachedInputTokens !== undefined && cacheWriteTokens !== undefined
      ? Math.max(0, inputTokens - cachedInputTokens - cacheWriteTokens) : undefined,
    totalTokens: count(raw?.total_tokens) ?? (inputTokens !== undefined && outputTokens !== undefined ? inputTokens + outputTokens : undefined),
    reasoningTokens: count(detail(raw?.completion_tokens_details, 'reasoning_tokens')),
  };
}
export type { ProviderSettings } from './shared.js';
