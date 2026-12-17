import { generateImage, NoImageGeneratedError, type GenerateImageCall } from 'ai';
import { z } from 'zod';
import { xaiImageRates } from './catalog.js';
import { Ledger } from './accounting.js';
import { Budget, classify } from './execution.js';
import { LlmError } from './errors.js';
import { fileReasons, validateFiles } from './validation.js';
import type { ImageModelDefinition, ImageRequest, ImageResult, ModelId, ProviderAdapter, RetryPolicy, Usage } from './types.js';
import type { ResolvedPricing } from './pricing.js';
import { tokenCount } from './providers/embedding-http.js';
const mockPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

const googleImageDetails = z.object({ usageMetadata: z.object({
  promptTokenCount: tokenCount.nullish(), candidatesTokenCount: tokenCount.nullish(),
  thoughtsTokenCount: tokenCount.nullish(), totalTokenCount: tokenCount.nullish(),
  candidatesTokensDetails: z.array(z.object({ modality: z.string(), tokenCount })).nullish(),
}) });
const openaiImageDetails = z.object({ images: z.tuple([z.object({ imageTokens: tokenCount.optional(), textTokens: tokenCount.optional() })]) });

function imageUsage(provider: string, call: GenerateImageCall, inputImages: number): Usage {
  const { inputTokens, outputTokens, totalTokens } = call.usage ?? {};
  const usage: Usage = { inputTokens, outputTokens, totalTokens, images: call.images.length, inputImages };
  if (provider === 'openai') {
    const details = openaiImageDetails.safeParse(call.providerMetadata?.openai).data?.images[0];
    return { ...usage, imageOutputTokens: outputTokens, imageInputTokens: details?.imageTokens ??
      (inputImages === 0 ? 0 : inputTokens !== undefined && details?.textTokens !== undefined ? inputTokens - details.textTokens : undefined) };
  }
  if (provider === 'google') {
    const raw = googleImageDetails.safeParse(call.providerMetadata?.google).data?.usageMetadata;
    // The SDK synthesizes zero counts and a total even for missing modalities.
    const imageTokens = raw?.candidatesTokensDetails?.filter(item => item.modality === 'IMAGE');
    const input = raw?.promptTokenCount == null ? undefined : inputTokens;
    const output = raw?.candidatesTokenCount == null ? undefined : outputTokens;
    return {
      ...usage, inputTokens: input, outputTokens: output, reasoningTokens: raw?.thoughtsTokenCount ?? undefined,
      totalTokens: raw?.totalTokenCount ?? (input !== undefined && output !== undefined ? totalTokens : undefined),
      imageOutputTokens: imageTokens?.length ? imageTokens.reduce((sum, item) => sum + item.tokenCount, 0)
        : raw?.candidatesTokenCount === 0 ? 0 : undefined,
    };
  }
  return usage;
}

export async function executeImages(input: ImageRequest<ModelId | 'mock'>, config: { providers: Map<string, ProviderAdapter>; models: Map<ModelId, ImageModelDefinition>; pricing: Map<ModelId, ResolvedPricing>; retries: RetryPolicy; fetch?: typeof fetch }): Promise<ImageResult> {
  if (!z.object({ model: z.string().regex(/^(mock|[^:]+:.+)$/), prompt: z.string().min(1), n: z.number().int().min(1).max(100).optional(), timeoutMs: z.number().int().positive().max(2_147_483_647).optional(), size: z.string().regex(/^\d+x\d+$/).optional(), aspectRatio: z.string().regex(/^\d+:\d+$/).optional(), seed: z.number().int().optional() }).strict().safeParse(Object.fromEntries(Object.entries(input).filter(([k]) => !['files', 'signal', 'providerOptions'].includes(k)))).success) throw new LlmError('INVALID_REQUEST');
  validateFiles(input.files ?? []);
  const budget = new Budget(input.timeoutMs ?? 60_000, input.signal);
  const imagePricing = input.model === 'mock' ? undefined : structuredClone(config.pricing.get(input.model));
  if (imagePricing && imagePricing.standardOrigins.image !== 'custom') {
    const resolution = input.providerOptions?.xai?.resolution ?? '1k';
    const quality = input.providerOptions?.xai?.quality ?? 'low';
    if (input.model === 'xai:grok-imagine-image-2.0' || input.model === 'xai:grok-imagine-image-quality') {
      // The retired Quality alias routes to Image 2.0 at low quality.
      const tier = input.model === 'xai:grok-imagine-image-quality' ? 'low' : quality;
      const rate = (resolution === '1k' || resolution === '1.5k' || resolution === '2k') && (tier === 'low' || tier === 'medium')
        ? xaiImageRates[tier][resolution] : undefined;
      if (rate === undefined) {
        delete imagePricing.entry.rates.image;
        delete imagePricing.standardOrigins.image;
      }
      else imagePricing.entry.rates.image = rate;
    }
  }
  const ledger = new Ledger(input.model === 'mock' ? undefined : imagePricing);
  try {
    budget.check();
    if (input.model === 'mock') return { model: 'mock', provider: 'mock', images: Array.from({ length: input.n ?? 1 }, () => ({ bytes: Buffer.from(mockPng, 'base64'), mediaType: 'image/png' })), attemptCount: 0, usage: { images: input.n ?? 1, inputTokens: 0, outputTokens: 0, totalTokens: 0 }, usageComplete: true, cost: { currency: 'USD', status: 'known', estimatedUsd: 0 }, entries: [] };
    const reasonsFor = (def: ImageModelDefinition) => [
      ...fileReasons(input.files ?? [], def.files),
      ...((input.n ?? 1) > def.maxImages ? ['too_many_images'] : []),
      ...(input.size !== undefined && !def.sizes?.includes(input.size) ? ['size_not_supported'] : []),
      ...(input.aspectRatio !== undefined && !def.aspectRatios?.includes(input.aspectRatio) ? ['aspect_ratio_not_supported'] : []),
      ...(input.seed !== undefined && !def.seed ? ['seed_not_supported'] : []),
    ];
    const definition = config.models.get(input.model);
    const reasons = definition ? reasonsFor(definition) : ['unknown_image_model'];
    if (reasons.length) throw new LlmError('UNSUPPORTED_CAPABILITY', { details: { model: input.model, operation: 'generateImage', reasons, validModels: [...config.models].filter(([, def]) => !reasonsFor(def).length).map(([model]) => ({ model, configured: !!config.providers.get(model.split(':')[0]!)?.resolveImageModel })) } });
    const providerId = input.model.split(':')[0]!;
    const adapter = config.providers.get(providerId);
    if (!adapter?.resolveImageModel) throw new LlmError('PROVIDER_NOT_CONFIGURED');
    const model = adapter.resolveImageModel(input.model.slice(providerId.length + 1), { fetch: config.fetch });
    const images: ImageResult['images'] = [];
    // Single-image calls prevent hidden SDK batching and preserve prior successes if a later call fails.
    for (let image = 0; image < (input.n ?? 1); image++) {
      for (let retry = 0; ; retry++) {
        budget.check(); ledger.begin(image + 1);
        const startedAt = Date.now();
        const recordMetadata = (call: GenerateImageCall) => ({
          billedUsdTicks: adapter.readBilledUsdTicks?.(call.providerMetadata),
          tokenPricing: providerId === 'openai' ? adapter.resolveTokenPricing?.(input.model.slice(providerId.length + 1), {
            providerMetadata: call.providerMetadata, providerOptions: input.providerOptions ?? {}, startedAt, finishedAt: Date.now(),
          }) : undefined,
        });
        try {
          const generated = await budget.race(generateImage({
            model, prompt: input.files?.length ? { text: input.prompt, images: input.files.map(f => f.bytes) } : input.prompt,
            n: 1, maxImagesPerCall: 1, size: input.size, aspectRatio: input.aspectRatio, seed: input.seed,
            providerOptions: providerId === 'xai' ? { ...input.providerOptions, xai: { resolution: '1k', quality: 'low', ...input.providerOptions?.xai } } : input.providerOptions, maxRetries: 0, abortSignal: budget.signal,
          }));
          const call = generated.calls[0]!;
          ledger.record(imageUsage(providerId, call, input.files?.length ?? 0), recordMetadata(call));
          images.push(...generated.images.map(i => ({ bytes: i.uint8Array, mediaType: i.mediaType })));
          break;
        } catch (error) {
          if (NoImageGeneratedError.isInstance(error) && error.calls?.length) {
            const call = error.calls[0]!;
            const tokenPricing = imagePricing?.entry.rates.imageOutput !== undefined &&
              imagePricing.entry.rates.image === undefined && imagePricing.entry.rates.inputImage === undefined;
            const usage = tokenPricing ? imageUsage(providerId, call, input.files?.length ?? 0) : { ...call.usage };
            ledger.record(usage, recordMetadata(call));
          }
          const failure = classify(error, budget);
          if (!failure.retryable || retry >= config.retries.maxRetries || images.length) throw failure;
          await budget.wait(Math.max(failure.retryAfterMs ?? 0, Math.min(config.retries.maxDelayMs, config.retries.baseDelayMs * 2 ** retry)));
        }
      }
    }
    return { ...ledger.snapshot(), model: input.model, provider: providerId, images };
  } catch (error) {
    const failure = classify(error, budget);
    throw new LlmError(failure.code, { retryable: failure.retryable, upstreamStatus: failure.upstreamStatus, details: failure.details, accounting: ledger.snapshot() });
  } finally { budget.close(); }
}
