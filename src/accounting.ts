import type { LanguageModelUsage } from 'ai';
import type { Accounting, AccountingEntry, TokenPricingContext, Usage, StructuredOutputDiagnostics } from './types.js';
import { calculateCost, type ResolvedPricing } from './pricing.js';

function count(n: number | undefined) { return n !== undefined && Number.isSafeInteger(n) && n >= 0 ? n : undefined; }

function decimalParts(value: string) {
  const [mantissa, exponent = '0'] = value.split('e');
  const [whole, fraction = ''] = mantissa!.split('.');
  return { units: BigInt(whole! + fraction), scale: fraction.length - Number(exponent) };
}

function sumDecimals(values: string[]) {
  const parts = values.map(decimalParts);
  const scale = Math.max(0, ...parts.map(part => part.scale));
  const units = parts.reduce((total, part) => total + part.units * 10n ** BigInt(scale - part.scale), 0n);
  if (!scale) return String(units);
  const digits = String(units).padStart(scale + 1, '0');
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
}

function decimalTicks(value: string) {
  const { units, scale } = decimalParts(value);
  if (scale > 10) return undefined;
  return count(Number(units * 10n ** BigInt(10 - scale)));
}
export function normalizeUsage(usage: LanguageModelUsage): Usage {
  return {
    inputTokens: count(usage.inputTokens), outputTokens: count(usage.outputTokens), totalTokens: count(usage.totalTokens),
    reasoningTokens: count(usage.outputTokenDetails?.reasoningTokens), cachedInputTokens: count(usage.inputTokenDetails?.cacheReadTokens),
    cacheWriteTokens: count(usage.inputTokenDetails?.cacheWriteTokens), uncachedInputTokens: count(usage.inputTokenDetails?.noCacheTokens),
  };
}
export class Ledger {
  readonly entries: AccountingEntry[] = [];
  attemptCount = 0;
  private active?: AccountingEntry;
  constructor(private readonly pricing: ResolvedPricing | undefined) {}
  begin(step: number) {
    this.attemptCount++;
    this.active = { attempt: this.attemptCount, step, usage: {}, cost: calculateCost(this.pricing, {}) };
    this.entries.push(this.active);
  }
  record(usage: Usage, metadata?: { responseId?: string; billedUsdTicks?: number; billedUsd?: number; expectsBilledUsd?: boolean; tokenPricing?: TokenPricingContext }) {
    if (!this.active) return;
    this.active.usage = Object.fromEntries(Object.entries(usage).map(([k, v]) => [k, count(v)]));
    const cost = calculateCost(this.pricing, this.active.usage, metadata?.tokenPricing);
    const decimal = metadata?.billedUsd;
    const billedUsd = decimal !== undefined && Number.isFinite(decimal) && decimal >= 0 ? sumDecimals([String(decimal)]) : undefined;
    const billedUsdTicks = billedUsd === undefined ? count(metadata?.billedUsdTicks) : decimalTicks(billedUsd);
    if (billedUsd !== undefined) cost.billedUsd = billedUsd;
    if (billedUsdTicks !== undefined) cost.billedUsdTicks = billedUsdTicks;
    if (!Object.values(cost.appliedPricing.origins).includes('custom')) {
      if (billedUsd !== undefined || billedUsdTicks !== undefined) {
        cost.status = 'known';
        cost.estimatedUsd = billedUsd !== undefined ? Number(billedUsd) : billedUsdTicks! / 10_000_000_000;
        cost.missing = [];
      } else if (metadata?.expectsBilledUsd) {
        cost.status = 'unknown';
        cost.estimatedUsd = null;
        cost.missing = ['billedUsd'];
      }
    }
    this.active.cost = cost;
    if (metadata?.responseId) this.active.responseId = metadata.responseId;
  }
  diagnose(value: StructuredOutputDiagnostics) {
    if (this.active) this.active.structuredOutput = structuredClone(value);
  }
  snapshot(): Accounting {
    const usage: Usage = {};
    const fields: (keyof Usage)[] = ['inputTokens', 'outputTokens', 'thinkingOutputTokens', 'totalTokens', 'reasoningTokens', 'cachedInputTokens', 'explicitCachedInputTokens', 'cacheWriteTokens', 'cacheWrite1hTokens', 'cacheWrite12hTokens', 'cacheWriteUnclassifiedTokens', 'uncachedInputTokens', 'imageInputTokens', 'imageOutputTokens', 'images', 'inputImages'];
    for (const key of fields) {
      const reported = this.entries.flatMap(e => e.usage[key] === undefined ? [] : [e.usage[key]!]);
      if (reported.length) usage[key] = reported.reduce((a, b) => a + b, 0);
    }
    const costs = this.entries.map(e => e.cost);
    const known = costs.flatMap(c => c.estimatedUsd === null ? [] : [c.estimatedUsd]);
    const status = costs.length && costs.every(c => c.status === 'known') ? 'known' : costs.some(c => c.status !== 'unknown') ? 'partial' : 'unknown';
    const billed = costs.flatMap(c => c.billedUsdTicks === undefined ? [] : [c.billedUsdTicks]);
    const billedUsdTicks = billed.reduce((sum, ticks) => sum + ticks, 0);
    const decimals = costs.flatMap(c => c.billedUsd === undefined ? [] : [c.billedUsd]);
    const billedUsd = decimals.length && decimals.length === costs.length ? sumDecimals(decimals) : undefined;
    const usesBilledTotal = billedUsd !== undefined && costs.every(c => c.estimatedUsd === Number(c.billedUsd));
    return {
      attemptCount: this.attemptCount, usage,
      usageComplete: this.entries.length > 0 && this.entries.every(({ usage, cost }) => {
        const { rates, tokenPricing } = cost.appliedPricing;
        if (tokenPricing?.cacheWriteRate !== undefined && usage.cacheWriteTokens === undefined) return false;
        if ((usage.images ?? 0) > 0 && rates.imageOutput === undefined) return true;
        if (usage.images !== undefined && (usage.imageOutputTokens === undefined ||
            (rates.imageInput !== undefined && usage.imageInputTokens === undefined))) return false;
        return usage.inputTokens !== undefined && usage.outputTokens !== undefined;
      }),
      cost: {
        currency: 'USD', status, estimatedUsd: usesBilledTotal ? Number(billedUsd) : known.length ? known.reduce((a, b) => a + b, 0) : null,
        ...(billedUsd !== undefined ? { billedUsd } : {}),
        ...(billed.length && billed.length === costs.length && Number.isSafeInteger(billedUsdTicks) ? { billedUsdTicks } : {}),
      },
      entries: structuredClone(this.entries),
    };
  }
}
