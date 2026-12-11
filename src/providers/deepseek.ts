import { createDeepSeek } from '@ai-sdk/deepseek';
import type { LanguageModelUsage } from 'ai';
import type { ProviderAdapter, ProviderOptions, TokenPricingContext, Usage } from '../types.js';
import { providerModels, settings, type ProviderSettings } from './shared.js';

/** Native Chat Completions preserves reasoning_content across tool steps. */
export function deepseekAdapter(input: ProviderSettings): ProviderAdapter {
  const config = settings(input);
  return {
    id: 'deepseek', models: providerModels('deepseek'),
    resolveModel: (id, context) => createDeepSeek({ ...config, fetch: config.fetch ?? context.fetch })(id),
    resolveOptions: (_, reasoning): ProviderOptions => !reasoning ? {} : {
      deepseek: reasoning.effort === 'none'
        ? { thinking: { type: 'disabled' } }
        : { thinking: { type: 'enabled' }, reasoningEffort: reasoning.effort },
    },
    normalizeUsage: deepseekUsage,
    resolveTokenPricing: config.baseURL === undefined || new URL(config.baseURL).hostname === 'api.deepseek.com'
      ? (_, { startedAt, finishedAt }) => deepSeekTokenPricing(startedAt, finishedAt) : undefined,
  };
}

// Official State Council public holiday schedules for 2026 and 2027.
// Weekends remain off-peak under DeepSeek's published UTC schedule, including makeup workdays.
const holidays: Partial<Record<number, readonly (readonly [string, string])[]>> = {
  2026: [['01-01', '01-03'], ['02-15', '02-23'], ['04-04', '04-06'], ['05-01', '05-05'],
    ['06-19', '06-21'], ['09-25', '09-27'], ['10-01', '10-07']],
  2027: [['01-01', '01-03'], ['02-05', '02-13'], ['04-03', '04-05'], ['05-01', '05-05'],
    ['06-09', '06-09'], ['09-15', '09-15'], ['10-01', '10-07']],
};

function peakRate(time: number): number | null {
  const date = new Date(time);
  const hour = date.getUTCHours();
  const peakHour = (hour >= 1 && hour < 4) || (hour >= 6 && hour < 10);
  if (!peakHour || date.getUTCDay() === 0 || date.getUTCDay() === 6) return 1;
  const holidayCalendar = holidays[date.getUTCFullYear()];
  if (!holidayCalendar) return null;
  // Both peak windows fall on the same calendar date in UTC and China.
  const day = date.toISOString().slice(5, 10);
  return holidayCalendar.some(([first, last]) => day >= first && day <= last) ? 1 : 2;
}

function deepSeekTokenPricing(startedAt: number, finishedAt: number): TokenPricingContext {
  if (startedAt < Date.UTC(2026, 7, 16, 16) || finishedAt < startedAt) return { tier: 'unverified', multiplier: null };
  const multiplier = peakRate(startedAt);
  const oneHour = 3_600_000;
  const nextHour = Math.floor(startedAt / oneHour) * oneHour + oneHour;
  for (let time = nextHour; time <= finishedAt; time += oneHour) {
    if (peakRate(time) !== multiplier) return { tier: 'unverified', multiplier: null };
  }
  return { tier: multiplier === 2 ? 'peak' : multiplier === 1 ? 'off-peak' : 'unverified', multiplier };
}

/** The SDK fills missing raw counts with zero. Preserve unknown consumption. */
function deepseekUsage(usage: LanguageModelUsage): Usage {
  const raw = usage.raw;
  const count = (value: unknown): number | undefined => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const detail = (value: unknown, key: string): unknown => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
  const inputTokens = count(raw?.prompt_tokens);
  const outputTokens = count(raw?.completion_tokens);
  const cachedInputTokens = count(raw?.prompt_cache_hit_tokens ?? detail(raw?.prompt_tokens_details, 'cached_tokens'));
  return {
    inputTokens, outputTokens, cachedInputTokens, cacheWriteTokens: 0,
    uncachedInputTokens: count(raw?.prompt_cache_miss_tokens) ?? (inputTokens !== undefined && cachedInputTokens !== undefined ? Math.max(0, inputTokens - cachedInputTokens) : undefined),
    totalTokens: count(raw?.total_tokens) ?? (inputTokens !== undefined && outputTokens !== undefined ? inputTokens + outputTokens : undefined),
    reasoningTokens: count(detail(raw?.completion_tokens_details, 'reasoning_tokens')),
  };
}
export type { ProviderSettings } from './shared.js';
