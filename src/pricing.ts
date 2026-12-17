import type { AppliedPricing, Cost, ModelId, PricingEntry, PricingTable, Rates, RateKey, TokenPricingContext, Usage } from './types.js';
import { invalidConfiguration } from './errors.js';

const keys: RateKey[] = ['input', 'output', 'thinkingOutput', 'cachedInput', 'cachedInputExplicit', 'cacheWrite', 'cacheWrite1h', 'cacheWrite12h', 'image', 'inputImage', 'imageInput', 'imageOutput'];
export interface ResolvedPricing { entry: PricingEntry; standardOrigins: AppliedPricing['origins']; longOrigins: AppliedPricing['origins']; contextOrigins?: AppliedPricing['origins'][]; internalSource?: string; internalVersion?: string }
function validateRates(rates: Rates) {
  if (!rates || typeof rates !== 'object' || Object.keys(rates).some(k => !keys.includes(k as RateKey))) invalidConfiguration();
  for (const value of Object.values(rates)) if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) invalidConfiguration();
}
function mergeRates(base: Rates = {}, override: Rates = {}) {
  return Object.fromEntries(keys.flatMap(k => override[k] !== undefined ? [[k, override[k]]] : base[k] !== undefined ? [[k, base[k]]] : [])) as Rates;
}
function origins(base: Rates, custom: Rates): AppliedPricing['origins'] {
  return Object.fromEntries(keys.flatMap<[RateKey, 'custom' | 'internal']>(k => custom[k] !== undefined ? [[k, 'custom']] : base[k] !== undefined ? [[k, 'internal']] : []));
}
export function resolvePricing(internal: Partial<Record<ModelId, PricingEntry>>, custom: PricingTable = {}): Map<ModelId, ResolvedPricing> {
  const result = new Map<ModelId, ResolvedPricing>();
  for (const id of new Set([...Object.keys(internal), ...Object.keys(custom)])) {
    if (!/^[^:]+:.+$/.test(id)) invalidConfiguration();
    const base = internal[id as ModelId]; const over = custom[id as ModelId];
    if (over && Object.keys(over).some(k => !['rates', 'longContext', 'contextTiers', 'source', 'version'].includes(k))) invalidConfiguration();
    const baseRates = base?.rates ?? {}; const overRates = over?.rates ?? {};
    validateRates(baseRates); validateRates(overRates);
    let longContext: PricingEntry['longContext'];
    if (over?.longContext !== null && (base?.longContext || over?.longContext)) {
      const minimumInputTokens = over?.longContext?.minimumInputTokens ?? base?.longContext?.minimumInputTokens;
      if (!minimumInputTokens || !Number.isSafeInteger(minimumInputTokens)) invalidConfiguration();
      const rates = mergeRates(base?.longContext?.rates, over?.longContext?.rates);
      validateRates(rates); longContext = { minimumInputTokens, rates };
    }
    const baseTiers = base?.contextTiers ?? [];
    const customTiers = over?.contextTiers;
    if (customTiers != null && !Array.isArray(customTiers)) invalidConfiguration();
    const contextTiers = (customTiers === null ? [] : customTiers ?? baseTiers).map((tier, i, tiers) => {
      if (!tier || !Number.isSafeInteger(tier.minimumInputTokens) || tier.minimumInputTokens <= (tiers[i - 1]?.minimumInputTokens ?? 0)) invalidConfiguration();
      validateRates(tier.rates);
      const inherited = baseTiers.find(candidate => candidate.minimumInputTokens === tier.minimumInputTokens);
      return { minimumInputTokens: tier.minimumInputTokens, rates: mergeRates(inherited?.rates, tier.rates) };
    });
    if (longContext && contextTiers.length) invalidConfiguration();
    result.set(id as ModelId, {
      entry: { rates: mergeRates(baseRates, overRates), longContext, contextTiers: contextTiers.length ? contextTiers : undefined,
        cachedInputFallback: base?.cachedInputFallback, tokenPricingRequired: base?.tokenPricingRequired,
        source: over?.source ?? base?.source, version: over?.version ?? base?.version },
      standardOrigins: origins(baseRates, overRates), longOrigins: origins(base?.longContext?.rates ?? {}, over?.longContext?.rates ?? {}),
      ...(contextTiers.length ? { contextOrigins: contextTiers.map(tier => origins(
        baseTiers.find(candidate => candidate.minimumInputTokens === tier.minimumInputTokens)?.rates ?? {},
        customTiers?.find(candidate => candidate.minimumInputTokens === tier.minimumInputTokens)?.rates ?? {},
      )) } : {}),
      internalSource: base?.source, internalVersion: base?.version,
    });
  }
  return result;
}
export function calculateCost(pricing: ResolvedPricing | undefined, usage: Usage, tokenPricing?: TokenPricingContext): Cost {
  const input = usage.inputTokens ?? remainder(usage.totalTokens, usage.outputTokens)
    ?? combine(usage.uncachedInputTokens, combine(usage.cachedInputTokens, usage.cacheWriteTokens));
  const tiers = pricing?.entry.contextTiers;
  const tierIndex = input === undefined ? -1 : tiers?.findLastIndex(tier => input >= tier.minimumInputTokens) ?? -1;
  const long = tierIndex >= 0 ? tiers![tierIndex] : pricing?.entry.longContext;
  const contextUnknown = (!!pricing?.entry.longContext || !!tiers?.length) && input === undefined;
  const useLong = !!long && input !== undefined && input >= long.minimumInputTokens;
  // Each tier inherits unspecified rates from the standard tier, but overrides do not cross tier boundaries.
  const rates = useLong ? mergeRates(pricing?.entry.rates, long?.rates) : { ...pricing?.entry.rates };
  const appliedPricing: AppliedPricing = {
    rates, origins: useLong ? { ...pricing?.standardOrigins, ...(tierIndex >= 0 ? pricing?.contextOrigins?.[tierIndex] : pricing?.longOrigins) } : { ...pricing?.standardOrigins },
    context: useLong ? 'long' : 'standard', source: pricing?.entry.source, version: pricing?.entry.version,
    internalSource: pricing?.internalSource, internalVersion: pricing?.internalVersion,
    ...(tokenPricing ? { tokenPricing: { ...tokenPricing } } : {}),
  };
  const cachedInputRateExists = rates.cachedInput !== undefined || (contextUnknown
    && (long?.rates.cachedInput !== undefined || tiers?.some(tier => tier.rates.cachedInput !== undefined)));
  if (contextUnknown) {
    const alternatives = tiers?.map((tier, i) => ({ rates: tier.rates, origins: pricing?.contextOrigins?.[i] }))
      ?? [{ rates: long?.rates, origins: pricing?.longOrigins }];
    for (const key of keys) {
      if (alternatives.some(tier => (tier.rates?.[key] ?? rates[key]) !== rates[key]
        || (tier.origins?.[key] ?? appliedPricing.origins[key]) !== appliedPricing.origins[key])) {
        delete rates[key];
        delete appliedPricing.origins[key];
      }
    }
  }
  if (tokenPricing?.cacheWriteRate != null && appliedPricing.origins.cacheWrite !== 'custom') {
    rates.cacheWrite = tokenPricing.cacheWriteRate;
    appliedPricing.origins.cacheWrite = 'internal';
  }
  const multiplier = tokenPricing ? validRate(tokenPricing.multiplier) : pricing?.entry.tokenPricingRequired ? null : 1;
  const cachedMultiplier = tokenPricing?.cachedInputMultiplier === undefined ? multiplier : validRate(tokenPricing.cachedInputMultiplier);
  const cachedInputFallback = pricing?.entry.cachedInputFallback !== false && !cachedInputRateExists;
  for (const key of keys) {
    if (key === 'image' || key === 'inputImage' || appliedPricing.origins[key] !== 'internal' || rates[key] === undefined) continue;
    const factor = key === 'cachedInput' ? cachedMultiplier : multiplier;
    if (factor === null) {
      delete rates[key];
      delete appliedPricing.origins[key];
    } else rates[key] *= factor;
  }
  const missing: string[] = [];
  let sum = 0; let known = 0;
  const add = (name: RateKey, tokens: number | undefined, rate: number | undefined) => {
    if (tokens === 0) return;
    if (tokens === undefined || rate === undefined) { missing.push(name); return; }
    sum += tokens * rate / (name === 'image' || name === 'inputImage' ? 1 : 1_000_000); known++;
  };
  const output = usage.outputTokens ?? remainder(usage.totalTokens, input);
  const cached = usage.cachedInputTokens ?? remainder(input, combine(usage.uncachedInputTokens, usage.cacheWriteTokens));
  const writes = usage.cacheWriteTokens ?? remainder(input, combine(usage.uncachedInputTokens, cached));
  const uncached = usage.uncachedInputTokens ?? remainder(input, combine(cached, writes));
  if (usage.images !== undefined) {
    if (rates.imageOutput !== undefined && rates.image === undefined && rates.inputImage === undefined) {
      if (rates.imageInput === undefined) add('input', input, rates.input);
      else {
        add('input', remainder(input, usage.imageInputTokens), rates.input);
        add('imageInput', usage.imageInputTokens, rates.imageInput);
      }
      if (rates.output !== undefined) {
        const text = remainder(output, usage.imageOutputTokens);
        add('output', text, rates.output);
        if (text === undefined && usage.reasoningTokens) add('output', usage.reasoningTokens, rates.output);
      }
      add('imageOutput', usage.imageOutputTokens ?? (rates.output === undefined ? output : undefined), rates.imageOutput);
    } else {
      add('image', usage.images, rates.image);
      add('inputImage', usage.inputImages, rates.inputImage);
    }
    return { currency: 'USD', status: missing.length ? (known ? 'partial' : 'unknown') : 'known', estimatedUsd: missing.length === 0 || known ? sum : null, missing, appliedPricing };
  }
  // With paid Gemini writes, the base input charge is certain even when the SDK
  // omits the write split. Keep the surcharge unresolved and respect custom rates.
  const baseOnly = tokenPricing?.cacheWriteRate !== undefined && writes === undefined &&
    appliedPricing.origins.input === 'internal' && appliedPricing.origins.cacheWrite !== 'custom';
  add('input', baseOnly ? remainder(input, cached) : uncached, rates.input);
  const explicitCachedInput = usage.explicitCachedInputTokens ?? 0;
  add('cachedInput', remainder(cached, explicitCachedInput), rates.cachedInput ?? (cachedInputFallback ? rates.input : undefined));
  add('cachedInputExplicit', explicitCachedInput, rates.cachedInputExplicit);
  const cacheWrite1h = usage.cacheWrite1hTokens ?? 0;
  const cacheWrite12h = usage.cacheWrite12hTokens ?? 0;
  const unclassifiedWrites = appliedPricing.origins.cacheWrite === 'custom' ? 0 : usage.cacheWriteUnclassifiedTokens ?? 0;
  const defaultWrites = remainder(writes, cacheWrite1h + cacheWrite12h + unclassifiedWrites);
  add('cacheWrite', defaultWrites, rates.cacheWrite);
  if (unclassifiedWrites > 0 && !missing.includes('cacheWrite')) missing.push('cacheWrite');
  add('cacheWrite1h', cacheWrite1h, rates.cacheWrite1h);
  add('cacheWrite12h', cacheWrite12h, rates.cacheWrite12h);
  const thinkingOutputRate = appliedPricing.origins.output === 'custom' && appliedPricing.origins.thinkingOutput !== 'custom'
    ? rates.output : rates.thinkingOutput;
  if (thinkingOutputRate === undefined || thinkingOutputRate === rates.output) {
    add('output', output, rates.output);
    if (output === undefined && usage.reasoningTokens && rates.output !== undefined) {
      add('output', usage.reasoningTokens, rates.output);
    }
  } else {
    add('output', output === 0 ? 0 : remainder(output, usage.thinkingOutputTokens), rates.output);
    if (usage.thinkingOutputTokens !== undefined) add('thinkingOutput', usage.thinkingOutputTokens, thinkingOutputRate);
  }
  // Reasoning is part of outputTokens and must not be charged twice.
  return { currency: 'USD', status: missing.length === 0 ? 'known' : known > 0 ? 'partial' : 'unknown', estimatedUsd: missing.length === 0 || known > 0 ? sum : null, missing, appliedPricing };
}

function remainder(total: number | undefined, part: number | undefined) {
  return total !== undefined && part !== undefined && part <= total ? total - part : undefined;
}

function combine(first: number | undefined, second: number | undefined) {
  return first === undefined || second === undefined ? undefined : first + second;
}

function validRate(value: number | null) {
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}
