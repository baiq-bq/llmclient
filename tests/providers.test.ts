import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createLlmClient, LanguageModel, LlmError, type BuiltinLanguageModel, type LlmRequest } from '../src/index.js';
import { openaiAdapter } from '../src/providers/openai.js';
import { anthropicAdapter } from '../src/providers/anthropic.js';
import { googleAdapter } from '../src/providers/google.js';
import { xaiAdapter } from '../src/providers/xai.js';
import { deepseekAdapter } from '../src/providers/deepseek.js';
import { kimiAdapter } from '../src/providers/kimi.js';
import { messages } from './helpers.js';
const models = [LanguageModel.GPT63Astra, LanguageModel.GPT62Astra, LanguageModel.GPT62Sol, LanguageModel.Gemini4Neon, LanguageModel.GPT6Astra, LanguageModel.ClaudeSonnet5, LanguageModel.Gemini38Flash, LanguageModel.Grok46, LanguageModel.GPT61Terra, LanguageModel.ClaudeHaiku55, LanguageModel.Gemini4Argon, LanguageModel.DeepSeekFlash, LanguageModel.DeepSeekV4Pro, LanguageModel.KimiK31Pro, LanguageModel.KimiK31ProHighspeed, LanguageModel.KimiK3] as const;
function client(transport: typeof fetch) { return createLlmClient({ providers: [openaiAdapter({ apiKey: 'synthetic' }), anthropicAdapter({ apiKey: 'synthetic' }), googleAdapter({ apiKey: 'synthetic' }), xaiAdapter({ apiKey: 'synthetic' }), deepseekAdapter({ apiKey: 'synthetic' }), kimiAdapter({ apiKey: 'synthetic' })], fetch: transport, retries: { maxRetries: 0, baseDelayMs: 0 } }); }
function response(model: BuiltinLanguageModel, text: string, kind: 'valid' | 'length' | 'filter' = 'valid') {
  if (model.startsWith('kimi:')) return { id: 'chat-1', object: 'chat.completion', created: 1, model: model.slice('kimi:'.length), choices: [{ index: 0, message: { role: 'assistant', content: text, reasoning_content: 'Synthetic reasoning' }, finish_reason: kind === 'length' ? 'length' : kind === 'filter' ? 'content_filter' : 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130, prompt_tokens_details: { cached_tokens: 10, cache_write_tokens: 20 }, completion_tokens_details: { reasoning_tokens: 10 } } };
  if (model.startsWith('deepseek:')) return { id: 'chat-1', object: 'chat.completion', created: 1, model: model.slice('deepseek:'.length), choices: [{ index: 0, message: { role: 'assistant', content: text, reasoning_content: 'Synthetic reasoning' }, finish_reason: kind === 'length' ? 'length' : kind === 'filter' ? 'content_filter' : 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130, prompt_cache_hit_tokens: 10, prompt_cache_miss_tokens: 90, completion_tokens_details: { reasoning_tokens: 10 } } };
  if (model.startsWith('google:')) return { candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: kind === 'length' ? 'MAX_TOKENS' : kind === 'filter' ? 'SAFETY' : 'STOP' }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 10, cachedContentTokenCount: 10, totalTokenCount: 130 } };
  if (model.startsWith('anthropic:')) return { id: 'message-1', type: 'message', role: 'assistant', model: model.slice('anthropic:'.length), content: [{ type: 'text', text }], stop_reason: kind === 'length' ? 'max_tokens' : kind === 'filter' ? 'refusal' : 'end_turn', stop_sequence: null, usage: { input_tokens: 80, output_tokens: 30, cache_read_input_tokens: 10, cache_creation_input_tokens: 10 } };
  return { id: 'response-1', created_at: 1, object: 'response', model: model.slice(model.indexOf(':') + 1), status: kind === 'valid' ? 'completed' : 'incomplete', ...(kind === 'valid' ? {} : { incomplete_details: { reason: kind === 'length' ? 'max_output_tokens' : 'content_filter' } }), output: [{ type: 'message', id: 'message-1', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 100, output_tokens: 30, total_tokens: 130, input_tokens_details: { cached_tokens: 10, cache_write_tokens: 0 }, output_tokens_details: { reasoning_tokens: 10 } } };
}
describe('real SDK adapters using simulated HTTP', () => {
  it('uses the exact xAI charge and preserves zero as a billed amount', async () => {
    const model = LanguageModel.Grok47;
    for (const ticks of [0, 37_756_001]) {
      const payload = { ...response(model, 'hello'), usage: {
        ...response(model, 'hello').usage, cost_in_usd_ticks: ticks,
      } };
      const result = await client(async () => Response.json(payload)).generate({ model, messages });
      expect(result.cost).toMatchObject({ status: 'known', estimatedUsd: ticks / 1e10, billedUsdTicks: ticks });
      expect(result.entries[0]!.cost).toMatchObject({ billedUsdTicks: ticks, missing: [] });
    }
  });
  it('records the final xAI charge on a streamed response', async () => {
    const model = LanguageModel.Grok47;
    const payload = { ...response(model, 'hello'), usage: {
      input_tokens: 100, output_tokens: 30, cost_in_usd_ticks: 81_234_567,
    } };
    const send = async () => new Response(`data: ${JSON.stringify({ type: 'response.completed', response: payload })}\n\n`, {
      headers: { 'content-type': 'text/event-stream' },
    });
    const streamed = client(send).stream({ model, messages });
    for await (const event of streamed.events) expect(event.type).toBeDefined();
    const result = await streamed.result;
    expect(result.cost).toMatchObject({ status: 'known', billedUsdTicks: 81_234_567, estimatedUsd: 0.0081234567 });
  });
  it('uses the published xAI regional estimate when the billed amount is omitted', async () => {
    const model = LanguageModel.Grok47;
    const regional = createLlmClient({
      providers: [xaiAdapter({ apiKey: 'synthetic', baseURL: 'https://us.api.x.ai/v1' })],
      fetch: async () => Response.json(response(model, 'hello')),
    });
    const result = await regional.generate({ model, messages });
    expect(result.cost.status).toBe('known');
    expect(result.cost.estimatedUsd).toBeCloseTo((90 * 2 + 10 * 0.5 + 30 * 6) * 1.1 / 1e6, 12);
  });
  it('keeps the xAI charge available when the caller uses a custom tariff', async () => {
    const model = LanguageModel.Grok47;
    const ticks = 37_756_001;
    const payload = { ...response(model, 'hello'), usage: {
      input_tokens: 100, output_tokens: 30, input_tokens_details: { cached_tokens: 10 }, cost_in_usd_ticks: ticks,
    } };
    const priced = createLlmClient({ providers: [xaiAdapter({ apiKey: 'synthetic' })],
      fetch: async () => Response.json(payload), pricing: { [model]: { rates: { output: 0 } } } });
    const result = await priced.generate({ model, messages });
    expect(result.cost.status).toBe('known');
    expect(result.cost.billedUsdTicks).toBe(ticks);
    expect(result.cost.estimatedUsd).toBeCloseTo((90 * 2 + 10 * 0.5) / 1e6, 12);
  });
  it.each([
    [{ cached_tokens: 10 }, 0, 0, 0.000481],
    [{ cached_tokens: 10, cache_write_tokens: 20 }, 20, 0, 0.000491],
    [{ cached_tokens: 10, cache_write_tokens: 20, cache_write_tokens_details: { ttl_30m_tokens: 12, ttl_12h_tokens: 8 } }, 20, 8, 0.000511],
  ] as const)('prices the cache counters reported by OpenAI (%j)', async (details, totalWrites, longWrites, expected) => {
    const model = LanguageModel.GPT62Sol;
    const payload = { ...response(model, 'hello'), usage: {
      input_tokens: 100, output_tokens: 30, input_tokens_details: details, output_tokens_details: { reasoning_tokens: 10 },
    } };
    const result = await client(async () => Response.json(payload)).generate({ model, messages });
    expect(result.usage).toMatchObject({ cacheWriteTokens: totalWrites, cacheWrite12hTokens: longWrites });
    expect(result.entries[0]).toMatchObject({ responseId: 'response-1', cost: { status: 'known', missing: [] } });
    expect(result.cost.estimatedUsd).toBeCloseTo(expected, 12);
  });
  it('records final OpenAI streaming usage and the response ID', async () => {
    const model = LanguageModel.GPT62Sol;
    const chunks = [
      { type: 'response.created', response: { id: 'resp_stream', model: 'gpt-6.2-sol', created_at: 1 } },
      { type: 'response.completed', response: { usage: { input_tokens: 100, output_tokens: 30,
        input_tokens_details: { cached_tokens: 10, cache_write_tokens: 20,
          cache_write_tokens_details: { ttl_30m_tokens: 12, ttl_12h_tokens: 8 } } } } },
    ];
    const send = async () => new Response(chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join(''), {
      headers: { 'content-type': 'text/event-stream' },
    });
    const streamed = client(send).stream({ model, messages });
    for await (const event of streamed.events) expect(event.type).toBeDefined();
    const result = await streamed.result;
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({ responseId: 'resp_stream', usage: { cacheWrite12hTokens: 8 }, cost: { status: 'known' } });
    expect(result.cost.estimatedUsd).toBeCloseTo(0.000511, 12);
  });
  it('applies Fast pricing to GPT-6.3 Astra without inheriting the 6.2 Ultrafast promotion', async () => {
    const model = LanguageModel.GPT63Astra;
    const send = async () => Response.json({ ...response(model, 'hello'), service_tier: 'priority' });
    const result = await client(send).generate({ model, messages });
    expect(result.cost.estimatedUsd).toBeCloseTo((90 * 16 + 10 * 0.8 + 30 * 80) / 1e6, 12);
    expect(openaiAdapter({ apiKey: 'synthetic' }).resolveTokenPricing!('gpt-6.3-astra', {
      providerMetadata: { openai: { serviceTier: 'ultrafast' } }, providerOptions: {}, startedAt: 0, finishedAt: 1,
    })?.multiplier).toBeNull();
  });
  it.each([['priority', 2], ['default', 1]])('prices the OpenAI tier actually served: %s', async (tier, factor) => {
    const model = LanguageModel.GPT62Sol;
    const send = async () => Response.json({ ...response(model, 'hello'), service_tier: tier });
    const result = await client(send).generate({ model, messages, providerOptions: { openai: { serviceTier: 'priority' } } });
    expect(result.cost.status).toBe('known');
    expect(result.cost.estimatedUsd).toBeCloseTo(0.000481 * factor, 12);
  });
  it.each([
    ['2027-01-10', 'known', undefined],
    ['2027-01-12', 'partial', undefined],
    ['2027-01-13', 'partial', 2.5],
  ] as const)('preserves Gemini 4 Flex charges with missing write usage on %s', async (date, status, writeRate) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(date));
    try {
      const model = LanguageModel.Gemini4Carbon;
      const payload = response(model, 'hello');
      const send = async () => Response.json({ ...payload, usageMetadata: { ...payload.usageMetadata, serviceTier: 'FLEX' } });
      const result = await client(send).generate({ model, messages });
      expect(result.cost.status).toBe(status);
      expect(result.cost.estimatedUsd).toBeCloseTo((90 * 2 + 10 * 0.1 + 30 * 10) / 1e6, 12);
      expect(result.entries[0]!.cost.appliedPricing.rates.cacheWrite).toBe(writeRate);
      if (status === 'partial') {
        expect(result.entries[0]!.cost.missing).toEqual(['cacheWrite']);
        expect(result.usage.cacheWriteTokens).toBeUndefined();
        expect(result.usageComplete).toBe(false);
      }
    } finally { clock.mockRestore(); }
  });
  it('keeps billed Gemini reasoning when candidate and total counts are absent', async () => {
    const model = LanguageModel.Gemini35FlashLite;
    const send = async () => Response.json({ ...response(model, 'hello'), usageMetadata: {
      promptTokenCount: 100, thoughtsTokenCount: 15,
    } });
    const result = await client(send).generate({ model, messages });
    expect(result.cost.status).toBe('partial');
    expect(result.cost.estimatedUsd).toBeCloseTo((100 * 0.3 + 15 * 2.5) / 1e6, 12);
  });
  it('uses the Gemini Flex rate for each billable token category', async () => {
    const model = LanguageModel.Gemini35FlashLite;
    const payload = response(model, 'hello');
    const send = async () => Response.json({ ...payload, usageMetadata: { ...payload.usageMetadata, serviceTier: 'FLEX' } });
    const result = await client(send).generate({ model, messages, providerOptions: { google: { serviceTier: 'flex' } } });
    expect(result.cost.status).toBe('known');
    expect(result.cost.estimatedUsd).toBeCloseTo((90 * 0.15 + 10 * 0.02 + 30 * 1.25) / 1e6, 12);
  });
  it('retains the Gemini input subtotal when the SDK defaults missing output to zero', async () => {
    const model = LanguageModel.Gemini35FlashLite;
    const send = async () => Response.json({
      ...response(model, 'hello'), usageMetadata: { promptTokenCount: 100, cachedContentTokenCount: 10 },
    });
    const result = await client(send).generate({ model, messages });
    expect(result.usage.outputTokens).toBeUndefined();
    expect(result.entries[0]!.cost).toMatchObject({ status: 'partial', missing: ['output'] });
    expect(result.cost.estimatedUsd).toBeCloseTo((90 * 0.3 + 10 * 0.03) / 1e6, 12);
  });
  it('stacks confirmed Anthropic Fast and US inference rates, including cache', async () => {
    const model = LanguageModel.ClaudeOpus55;
    const payload = response(model, 'hello');
    const send = async () => Response.json({ ...payload, usage: { ...payload.usage, speed: 'fast', inference_geo: 'us' } });
    const result = await client(send).generate({ model, messages, providerOptions: { anthropic: { speed: 'fast', inferenceGeo: 'us' } } });
    expect(result.entries[0]!.cost.appliedPricing.tokenPricing?.tier).toBe('fast-us');
    expect(result.cost.status).toBe('known');
    expect(result.cost.estimatedUsd).toBeCloseTo(2.2 * (80 * 4 + 10 * 0.2 + 10 * 5 + 30 * 20) / 1e6, 12);
  });
  it.each([
    [LanguageModel.ClaudeSonnet55, 0.000492],
    [LanguageModel.ClaudeSonnet56, 0.000492],
    [LanguageModel.ClaudeOpus56, 0.000984],
  ] as const)('prices both cache lifetimes for %s using the reported token split', async (model, expected) => {
    const payload = { ...response(model, 'hello'), usage: {
      input_tokens: 80, output_tokens: 30, cache_read_input_tokens: 10, cache_creation_input_tokens: 10,
      cache_creation: { ephemeral_5m_input_tokens: 6, ephemeral_1h_input_tokens: 4 },
    } };
    const result = await client(async () => Response.json(payload)).generate({ model, messages });
    expect(result.usage).toMatchObject({ cacheWriteTokens: 10, cacheWrite1hTokens: 4, cachedInputTokens: 10 });
    expect(result.cost.status).toBe('known');
    expect(result.cost.estimatedUsd).toBeCloseTo(expected, 12);
  });
  it.each(models)('generates text and normalizes accounting for %s', async model => {
    const send = vi.fn<typeof fetch>(async () => Response.json(response(model, 'hello')));
    const result = await client(send).generate({ model, messages });
    expect(result.text).toBe('hello'); expect(result.attemptCount).toBe(1); expect(result.usage.inputTokens).toBe(100); expect(result.usage.outputTokens).toBe(30); expect(send).toHaveBeenCalledOnce();
  });
  it.each(models)('sends structured schema and validates %s', async model => {
    let body: any;
    const send = vi.fn<typeof fetch>(async (_, init) => { body = JSON.parse(String(init?.body)); return Response.json(response(model, '{"title":"book"}')); });
    const result = await client(send).generateObject({ model, messages }, { name: 'book', schema: z.object({ title: z.string() }) });
    expect(result.object.title).toBe('book');
    if (model.startsWith('google:')) expect(body.generationConfig.responseMimeType).toBe('application/json');
    else if (model.startsWith('anthropic:')) expect(body.output_config.format.type).toBe('json_schema');
    else if (model.startsWith('deepseek:')) {
      expect(body.response_format).toEqual({ type: 'json_object' });
      expect(body.messages[0].content).toContain('Return JSON that conforms');
      expect(body.messages[0].content).toContain('title');
    }
    else if (model.startsWith('kimi:')) expect(body.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true, name: 'book', schema: { type: 'object', properties: { title: { type: 'string' } } } } });
    else expect(body.text.format).toMatchObject({ type: 'json_schema', strict: true });
  });
  it.each(models)('preserves usage for invalid structured output from %s', async model => {
    const send = vi.fn<typeof fetch>(async () => Response.json(response(model, '{"title":1}')));
    const error = await client(send).generateObject({ model, messages }, { schema: z.object({ title: z.string() }) }).catch(e => e);
    expect(error.code).toBe('STRUCTURED_OUTPUT_ERROR'); expect(error.accounting.usage.inputTokens).toBe(100); expect(send).toHaveBeenCalledOnce();
  });
  it.each(models)('preserves truncation and usage from %s', async model => {
    const send = vi.fn<typeof fetch>(async () => Response.json(response(model, '{"title":"book"}', 'length')));
    const error = await client(send).generateObject({ model, messages }, { schema: z.object({ title: z.string() }) }).catch(e => e);
    expect(error.code).toBe('TRUNCATED_OUTPUT'); expect(error.accounting.usage.inputTokens).toBe(100);
  });
  it.each(models)('maps reasoning exactly and disables SDK retries for %s', async model => {
    let body: any;
    const send = vi.fn<typeof fetch>(async (_, init) => { body = JSON.parse(String(init?.body)); return Response.json({ error: { message: 'private' } }, { status: 503 }); });
    await expect(client(send).generate({ model, messages, reasoning: { effort: 'high' } })).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
    expect(send).toHaveBeenCalledOnce();
    if (model.startsWith('google:')) expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe('high');
    else if (model.startsWith('anthropic:')) { expect(body.thinking.type).toBe('adaptive'); expect(body.output_config.effort).toBe('high'); }
    else if (model.startsWith('deepseek:')) { expect(body.thinking.type).toBe('enabled'); expect(body.reasoning_effort).toBe('high'); }
    else if (model.startsWith('kimi:')) { expect(body.reasoning_effort).toBe('high'); expect(body.thinking).toBeUndefined(); }
    else expect(body.reasoning.effort).toBe('high');
  });
  it('adds the Haiku thinking budget to its output limit', async () => {
    let body: any; const send = vi.fn<typeof fetch>(async (_, init) => { body = JSON.parse(String(init?.body)); return Response.json({}, { status: 400 }); });
    await client(send).generate({ model: LanguageModel.ClaudeHaiku45, messages, reasoning: { effort: 'low' }, maxOutputTokens: 4096 }).catch(() => {});
    expect(body.thinking).toEqual({ type: 'enabled', budget_tokens: 1024 }); expect(body.max_tokens).toBe(5120);
  });
  it.each(models)('forwards cancellation to %s', async model => {
    const controller = new AbortController(); let signal: AbortSignal | null | undefined;
    const send = vi.fn<typeof fetch>(async (_, init) => { signal = init?.signal; controller.abort(); return new Promise(() => {}); });
    await expect(client(send).generate({ model, messages, signal: controller.signal })).rejects.toMatchObject({ code: 'ABORTED' }); expect(signal?.aborted).toBe(true); expect(send).toHaveBeenCalledOnce();
  });
  it('rejects unsupported capability before I/O with structured alternatives', async () => {
    const send = vi.fn<typeof fetch>();
    const error = await client(send).generate({ model: LanguageModel.GPT6Astra, messages, temperature: 1 }).catch(e => e);
    expect(error).toBeInstanceOf(LlmError); expect(error.details.reasons).toContain('temperature_not_supported');
    expect(error.details.validModels).toContainEqual({ model: LanguageModel.Gemini38Flash, configured: true }); expect(send).not.toHaveBeenCalled();
  });
  it('allows native PDF input for OpenAI, Anthropic and Google', async () => {
    for (const model of [LanguageModel.GPT6Astra, LanguageModel.ClaudeSonnet5, LanguageModel.Gemini38Flash]) {
      let body: any; const send = vi.fn<typeof fetch>(async (_, init) => { body = JSON.parse(String(init?.body)); return Response.json(response(model, 'hello')); });
      await client(send).generate({ model, messages, files: [{ bytes: Buffer.from('%PDF-1.7 synthetic'), mediaType: 'application/pdf', filename: 'test.pdf' }] });
      expect(send).toHaveBeenCalledOnce(); expect(JSON.stringify(body)).toMatch(/application\/pdf|document|input_file/);
    }
  });
  it('passes native DOCX to OpenAI Responses without conversion', async () => {
    let body: any; const send = vi.fn<typeof fetch>(async (_, init) => { body = JSON.parse(String(init?.body)); return Response.json(response(LanguageModel.GPT6Astra, 'hello')); });
    await client(send).generate({ model: LanguageModel.GPT6Astra, messages, files: [{ bytes: Buffer.from('PK synthetic'), mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', filename: 'test.docx' }] });
    expect(body.input[0].content[0]).toMatchObject({ type: 'input_file', filename: 'test.docx' }); expect(body.input[0].content[0].file_data).toContain('wordprocessingml.document');
  });
  it('rejects DOCX on Google with OpenAI as compatible alternative', async () => {
    const send = vi.fn<typeof fetch>();
    const error = await client(send).generate({ model: LanguageModel.Gemini38Flash, messages, files: [{ bytes: Buffer.from('PK synthetic'), mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', filename: 'test.docx' }] }).catch(e => e);
    expect(error.details.reasons).toContain('unsupported_media_type'); expect(error.details.validModels).toEqual(expect.arrayContaining([{ model: LanguageModel.GPT6Astra, configured: true }])); expect(send).not.toHaveBeenCalled();
  });
  it('validates embedded file parts, sizes and counts before I/O', async () => {
    const send = vi.fn<typeof fetch>();
    const error = await client(send).generate({ model: LanguageModel.Gemini38Flash, messages: [{ role: 'user', content: [{ type: 'file', data: Buffer.alloc(5 * 1024 * 1024 + 1), mediaType: 'application/pdf' }] }] }).catch(e => e);
    expect(error.details.reasons).toContain('file_too_large'); expect(error.details.validModels).toContainEqual({ model: LanguageModel.GPT6Astra, configured: true }); expect(send).not.toHaveBeenCalled();
  });
  it('labels unconfigured valid alternatives explicitly', async () => {
    const c = createLlmClient({ providers: [googleAdapter({ apiKey: 'synthetic', fetch: vi.fn() })] });
    const error = await c.generate({ model: LanguageModel.Gemini38Flash, messages, files: [{ bytes: Buffer.from('PK'), mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }] }).catch(e => e);
    expect(error.details.validModels).toEqual(expect.arrayContaining([{ model: LanguageModel.GPT6Astra, configured: false }]));
  });
});
