import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { z } from 'zod';
import { normalizeUsage } from '../accounting.js';
import type { ModelDefinition, ProviderAdapter, ProviderOptions } from '../types.js';
import { providerModels, settings, type ProviderSettings } from './shared.js';

const billedCost = z.object({ cost: z.number().nonnegative() });
const metadataCost = z.object({ usage: billedCost });

export function openrouterAdapter<const Models extends Record<string, ModelDefinition> = {}>(
  input: ProviderSettings & { models?: Models },
): Omit<ProviderAdapter, 'id' | 'models'> & { id: 'openrouter'; models: Models } {
  const { models, ...connection } = input;
  const config = settings(connection);
  return {
    id: 'openrouter',
    models: { ...providerModels('openrouter'), ...models } as Models,
    resolveModel: (id, context) => createOpenRouter({
      ...config, fetch: config.fetch ?? context.fetch,
    }).chat(id),
    resolveOptions: (_, reasoning): ProviderOptions => {
      if (!reasoning) return {};
      if (reasoning.budgetTokens !== undefined) return { openrouter: { reasoning: { max_tokens: reasoning.budgetTokens } } };
      return { openrouter: { reasoning: { effort: reasoning.effort === 'max' ? 'xhigh' : reasoning.effort } } };
    },
    normalizeUsage: usage => {
      if (usage.raw == null) return {};
      const normalized = normalizeUsage(usage);
      const writes = normalized.cacheWriteTokens ?? 0;
      const input = normalized.inputTokens;
      const cached = normalized.cachedInputTokens;
      const uncached = input !== undefined && cached !== undefined ? input - cached - writes : undefined;
      return { ...normalized, cacheWriteTokens: writes, uncachedInputTokens: uncached };
    },
    readBilledUsd: (metadata, usage) => metadataCost.safeParse(metadata?.openrouter).data?.usage.cost
      ?? billedCost.safeParse(usage?.raw).data?.cost,
  };
}

export type { ProviderSettings } from './shared.js';
