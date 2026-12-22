import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createLlmClient, LanguageModel, tool } from '../src/index.js';
import { openrouterAdapter } from '../src/providers/openrouter.js';
import { messages } from './helpers.js';

const model = LanguageModel.OpenRouterGPT62Sol;
function response(cost?: number, content = 'Hello') {
  return {
    id: 'gen-synthetic',
    model: 'openai/gpt-6.2-sol',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130,
      prompt_tokens_details: { cached_tokens: 10, cache_write_tokens: 20 }, cost },
  };
}

function client(fetch: typeof globalThis.fetch) {
  return createLlmClient({ providers: [openrouterAdapter({ apiKey: 'synthetic' })], fetch, retries: { maxRetries: 0 } });
}

describe('OpenRouter billing', () => {
  it.each([
    [LanguageModel.OpenRouterGPT63Astra, 'openai/gpt-6.3-astra', 0.004, '0.004'],
    [LanguageModel.OpenRouterGPT62Sol, 'openai/gpt-6.2-sol', 0.000018228123, '0.000018228123'],
    [LanguageModel.OpenRouterClaudeSonnet56, 'anthropic/claude-sonnet-5.6', 0.003, '0.003'],
    [LanguageModel.OpenRouterClaudeOpus56, 'anthropic/claude-opus-5.6', 0.006, '0.006'],
    [LanguageModel.OpenRouterClaudeSonnet55, 'anthropic/claude-sonnet-5.5', 0, '0'],
    [LanguageModel.OpenRouterGemini38Flash, 'google/gemini-3.8-flash', 0.000018228, '0.000018228'],
  ] as const)('sends %s through OpenRouter and uses the reported cost', async (model, slug, cost, billedUsd) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
      expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer synthetic');
      expect(JSON.parse(String(init?.body))).toMatchObject({ model: slug });
      return Response.json(response(cost));
    });
    const result = await client(fetch).generate({ model, messages });
    expect(result.cost).toMatchObject({ status: 'known', estimatedUsd: cost, billedUsd });
    expect(result.entries[0]).toMatchObject({
      responseId: 'gen-synthetic', usage: { cacheWriteTokens: 20, uncachedInputTokens: 70 }, cost: { billedUsd, missing: [] },
    });
    expect(result.cost.billedUsdTicks).toBe(billedUsd === '0.000018228123' ? undefined : Math.round(cost * 1e10));
  });

  it('records a charge sent in the final usage-only streaming frame', async () => {
    const chunks = [
      { id: 'gen-stream', model: 'openai/gpt-6.2-sol', choices: [{ index: 0, delta: { content: 'Hello' }, finish_reason: 'stop' }] },
      { id: 'gen-stream', choices: [], usage: response(0.000000000001).usage },
    ];
    const send = async (_: RequestInfo | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        stream: true, provider: { only: ['anthropic'], require_parameters: true },
      });
      return new Response(chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      });
    };
    const stream = client(send).stream({ model: LanguageModel.OpenRouterClaudeSonnet55, messages,
      providerOptions: { openrouter: { provider: { only: ['anthropic'], require_parameters: true } } },
    });
    for await (const event of stream.events) expect(event.type).toBeTruthy();
    const result = await stream.result;
    expect(result.cost).toMatchObject({ status: 'known', billedUsd: '0.000000000001' });
    expect(result.entries[0]!.responseId).toBe('gen-stream');
  });

  it('sums reported decimals across tool steps and preserves a subtotal if a step omits cost', async () => {
    for (const secondCost of [0.2, undefined]) {
      const first = { ...response(0.1), choices: [{ index: 0, finish_reason: 'tool_calls', message: { role: 'assistant', content: null,
        tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'price', arguments: '{}' } }],
      } }] };
      const send = vi.fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(Response.json(first))
        .mockResolvedValueOnce(Response.json({ ...response(secondCost), id: 'gen-2' }));
      const result = await client(send).generate({ model, messages, tools: {
        price: tool({ description: 'Get the price', inputSchema: z.object({}), execute: () => 5 }),
      } });
      expect(result.entries.map(entry => entry.cost.billedUsd)).toEqual(['0.1', secondCost === undefined ? undefined : '0.2']);
      expect(result.cost).toMatchObject(secondCost === undefined
        ? { status: 'partial', estimatedUsd: 0.1 }
        : { status: 'known', estimatedUsd: 0.3, billedUsd: '0.3' });
      expect(result.cost.billedUsd).toBe(secondCost === undefined ? undefined : '0.3');
    }
  });

  it('retains the billed amount when local structured-output validation fails', async () => {
    await expect(client(async () => Response.json(response(0.001, '{"title":false}'))).generateObject(
      { model, messages }, { name: 'book', schema: z.object({ title: z.string() }) },
    )).rejects.toMatchObject({ accounting: { cost: { status: 'known', billedUsd: '0.001' } } });
  });

  it('registers additional exact model IDs and keeps a missing charge unknown', async () => {
    const providers = [openrouterAdapter({ apiKey: 'synthetic', models: {
      'openrouter/free': { capabilities: { images: false, tools: false, structuredOutput: false, streaming: true, maxOutputTokens: 1024 } },
    } })];
    const result = await createLlmClient({ providers, fetch: async () => Response.json(response()) })
      .generate({ model: 'openrouter:openrouter/free', messages, maxOutputTokens: 512 });
    expect(result.cost).toEqual({ currency: 'USD', status: 'unknown', estimatedUsd: null });
    expect(result.entries[0]!.cost.missing).toEqual(['billedUsd']);
  });

  it('distinguishes a missing charge from a reported zero even when token counters are zero', async () => {
    const fetch = async () => Response.json({
      ...response(), usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    });
    const result = await client(fetch).generate({ model, messages });
    expect(result.cost).toEqual({ currency: 'USD', status: 'unknown', estimatedUsd: null });
    expect(result.entries[0]!.cost.missing).toEqual(['billedUsd']);
  });
});
