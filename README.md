# @baiq-bq/llmclient

<a href="https://baiq.eu"><img src="https://baiq.eu/assets/baiq-logotipo-positivo-rgb.svg" alt="baiq" width="120"></a>

A TypeScript client for Node.js 24+ built on the AI SDK. It supports text, validated objects, streaming, tools, image generation and editing, text embeddings, and per-attempt usage and cost. It works with OpenAI, Anthropic, Google Gemini, xAI, DeepSeek, Kimi and Qwen for direct generation, and with OpenRouter for routed language models. OpenAI, Google Gemini, Voyage AI and DeepInfra support embeddings. An offline mock provider is included.

Developed by BQ. [bq.land](https://bq.land) · [baiq.eu](https://baiq.eu)

[Changelog](https://github.com/baiq-bq/llmclient/blob/main/CHANGELOG.md) · [GitHub releases](https://github.com/baiq-bq/llmclient/releases)

## Install and run

| Package manager | Install the client | Add a provider SDK, for example OpenAI |
| --- | --- | --- |
| npm | `npm install @baiq-bq/llmclient` | `npm install @ai-sdk/openai` |
| pnpm | `pnpm add @baiq-bq/llmclient` | `pnpm add @ai-sdk/openai` |
| Yarn | `yarn add @baiq-bq/llmclient` | `yarn add @ai-sdk/openai zod` |
| Bun | `bun add @baiq-bq/llmclient` | `bun add @ai-sdk/openai` |

Use Node.js 24+ to run the examples, whichever package manager you use. Save this as `example.mjs` and run `node example.mjs` or `yarn node example.mjs` with Yarn Plug'n'Play. Mock mode works without a network connection or credentials.

```js
import { createLlmClient, LanguageModel } from '@baiq-bq/llmclient';

const client = createLlmClient({ providers: [], mock: { text: 'Hello from llmclient' } });
const result = await client.generate({
  model: LanguageModel.Mock,
  messages: [{ role: 'user', content: 'Hello' }],
});
console.log(result.text, result.cost);
```

For a live call, install the SDK for your provider and configure its credentials. SDKs are optional peer dependencies. With Yarn Plug'n'Play, declare the SDK's required peers in your application, such as `zod` for OpenAI. For the example below, set `OPENAI_API_KEY` in the application environment.

```js
import { createLlmClient, LanguageModel } from '@baiq-bq/llmclient';
import { openaiAdapter } from '@baiq-bq/llmclient/providers/openai';

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) throw new Error('Set OPENAI_API_KEY');
const client = createLlmClient({
  providers: [openaiAdapter({ apiKey })],
  defaults: { model: LanguageModel.GPT62Sol },
});
const result = await client.generate({
  messages: [{ role: 'user', content: 'Explain what an API is in one sentence.' }],
  reasoning: { effort: 'low' },
});
console.log(result.text, result.usage, result.cost);
```

If you are migrating from an earlier distribution, update your imports to `@baiq-bq/llmclient`.

The package includes ESM and CommonJS exports and TypeScript declarations. Each adapter is imported from its own subpath. Pass credentials explicitly from your application. The client does not read environment variables and does not log credentials, prompts or provider response bodies.

## Agent skill

The npm distribution includes a consumer skill at `node_modules/@baiq-bq/llmclient/skills/llmclient/SKILL.md`. An agent can read that file directly. For automatic discovery in a client that scans project skills, copy the entire skill directory, including references, to the location used by your agent. For Codex:

```bash
mkdir -p .agents/skills
cp -R node_modules/@baiq-bq/llmclient/skills/llmclient .agents/skills/
```

With Yarn Plug'n'Play, run `yarn unplug @baiq-bq/llmclient` and copy the skill from the package directory under `.yarn/unplugged`. Refresh a copied skill when you upgrade the package. The repository's maintainer rules are separate from this consumer skill. [View the skill on GitHub](https://github.com/baiq-bq/llmclient/tree/main/skills/llmclient)

## Providers and model selection

| Provider | Adapter import suffix | SDK to install | Representative text models |
| --- | --- | --- | --- |
| OpenAI | `providers/openai` | `@ai-sdk/openai` | GPT-6.2 Sol, GPT-6.3 Astra, GPT-6.1 Terra, GPT-6 Luna |
| Anthropic | `providers/anthropic` | `@ai-sdk/anthropic` | Claude Sonnet 5.6, Opus 5.6, Haiku 5.5, Fable 5.2 |
| Google | `providers/google` | `@ai-sdk/google` | Gemini 4 Hydrogen, Neon and Carbon |
| xAI | `providers/xai` | `@ai-sdk/xai` | Grok 4.7, 4.6 and Build 0.1 |
| DeepSeek | `providers/deepseek` | `@ai-sdk/deepseek` | DeepSeek Flash and V4 Pro |
| Qwen (Alibaba Cloud Model Studio) | `providers/qwen` | `@ai-sdk/alibaba` | Qwen4 Max, Qwen4 35B A3B, Qwen3.8 Max and Flash |
| Kimi (Moonshot AI) | `providers/kimi` | `@ai-sdk/moonshotai` | Kimi K3.1 Pro, Highspeed and K3 |
| OpenRouter | `providers/openrouter` | `@openrouter/ai-sdk-provider` | GPT-6.3 Astra, GPT-6.2 Sol, Claude Sonnet 5.6, Opus 5.6 and Gemini 3.8 Flash |

Use `LanguageModel.ClaudeSonnet56` or `LanguageModel.ClaudeOpus56` for direct Anthropic requests. Both support up to 128,000 output tokens and always use adaptive thinking. Sonnet 5.6 defaults to medium effort. Opus 5.6 requires 30-day retention unless your organization qualifies for zero data retention. Keep earlier turns, tools and the system prompt unchanged when continuing a conversation. [Anthropic migration notes](https://platform.claude.com/docs/en/release-notes/overview)

Use the installed package's `LanguageModel` and `ImageModel` constants for exact IDs and TypeScript autocomplete. Use `client.listModels()` to inspect supported operations, reasoning levels, file constraints and which providers are configured. Catalog inclusion does not establish provider account access or regional availability. For example, Claude Mythos requires approval, and preview or older aliases can change upstream.

Gemini 4 supports up to 65,536 output tokens through the synchronous adapter. Neon and Hydrogen support `xhigh` with `@ai-sdk/google` 4.0.137 or later within v4. DeepSeek Flash supports vision and V4 Pro is text-only in this adapter. Kimi K3 models always reason and expose `low`, `high` and `max`. GPT-6.1 Terra's `none` is unavailable through the installed SDK. See [Text embeddings](#text-embeddings) for vector model selection and adapter setup.

### Provider-specific notes

- **DeepSeek** uses native Chat Completions and preserves `reasoning_content` across conversation and tool steps. The supported efforts are `none`, `low`, `high` and `max`. The provider defaults to `high` when omitted. The output limit is 393,216 tokens including reasoning. Flash accepts common image formats including GIF, and the text adapter does not expose PDF or temperature. [DeepSeek model details](https://api-docs.deepseek.com/quick_start/pricing/)
- **Kimi** uses native Chat Completions, preserves reasoning across turns and sends strict JSON Schema for objects. The adapter caps output at 32,768 tokens and accepts PNG, JPEG, WebP and GIF references up to the catalog limits. PDF, DOCX and image generation are outside this adapter's scope. All three K3 models include published five-minute and one-hour rates. When Kimi reports only a combined total for a nondefault lifetime, the priced subtotal is retained. A `cacheWrite` override can apply an independently verified rate to that total. Check the provider's retention behavior when refreshing existing cache entries. [Kimi cache documentation](https://platform.kimi.ai/docs/guide/context-caching)

### OpenRouter

Install the optional SDK with `npm install @openrouter/ai-sdk-provider@^3.1.0`. Use an OpenRouter API key for calls to all model families selected through this adapter. Each call uses the registered OpenRouter model slug.

```ts
import { createLlmClient, LanguageModel } from '@baiq-bq/llmclient';
import { openrouterAdapter } from '@baiq-bq/llmclient/providers/openrouter';

const openRouterApiKey = process.env.OPENROUTER_API_KEY;
if (!openRouterApiKey) throw new Error('Set OPENROUTER_API_KEY');

const client = createLlmClient({
  providers: [openrouterAdapter({ apiKey: openRouterApiKey })],
});
const messages = [{ role: 'user' as const, content: 'Summarize this project in one sentence.' }];

for (const model of [
  LanguageModel.OpenRouterGPT63Astra,      // openrouter:openai/gpt-6.3-astra
  LanguageModel.OpenRouterGPT62Sol,        // openrouter:openai/gpt-6.2-sol
  LanguageModel.OpenRouterClaudeSonnet56,  // openrouter:anthropic/claude-sonnet-5.6
  LanguageModel.OpenRouterClaudeOpus56,    // openrouter:anthropic/claude-opus-5.6
  LanguageModel.OpenRouterGemini38Flash,  // openrouter:google/gemini-3.8-flash
]) {
  const result = await client.generate({ model, messages });
  console.log(model, result.cost.status, result.cost.billedUsd);
}
```

By default, OpenRouter chooses the serving endpoint for the requested model. To allow only a specific endpoint provider, pass its OpenRouter provider slug in `provider.only`. Use this same request syntax for streaming, and read the billed amount from the final result.

```ts
const streamed = client.stream({
  model: LanguageModel.OpenRouterClaudeSonnet56,
  messages,
  providerOptions: {
    openrouter: { provider: { only: ['anthropic'], require_parameters: true } },
  },
});
for await (const event of streamed.events) {
  if (event.type === 'text-delta') process.stdout.write(event.text);
}
const result = await streamed.result;
console.log(result.cost.billedUsd, result.entries.map(entry => entry.responseId));
```

To select another model, register its exact slug in `openrouterAdapter({ apiKey, models })` with capabilities from the OpenRouter catalog, then request it as `openrouter:<slug>`. The adapter uses Chat Completions for text, validated objects and streams. [Model catalog](https://openrouter.ai/models) · [Provider routing](https://openrouter.ai/docs/guides/routing/provider-selection)

OpenRouter's reported `usage.cost` is exposed in `cost.billedUsd` as a USD decimal string, including the string `"0"` when OpenRouter reports a zero charge. Store `entries[].cost.billedUsd` and `responseId` for reconciliation. The operation has a `billedUsd` total when every attempt reports a charge. `billedUsdTicks` is also available when the amount fits exactly in 10⁻¹⁰ USD ticks and a safe integer. Custom prices continue to control `estimatedUsd` if configured. Without a reported charge or custom prices, the affected attempt stays unknown. For BYOK, `billedUsd` follows the amount charged by OpenRouter. The upstream provider may bill separately. [OpenRouter usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting)

### Qwen on Alibaba Cloud Model Studio

Install `@ai-sdk/alibaba` and pass the Model Studio API key to `qwenAdapter`. The default endpoint serves Singapore. For another region or a Token Plan subscription, pass that workspace's OpenAI-compatible `baseURL`.

```ts
import { createLlmClient, LanguageModel } from '@baiq-bq/llmclient';
import { qwenAdapter } from '@baiq-bq/llmclient/providers/qwen';

const client = createLlmClient({ providers: [qwenAdapter({ apiKey })] });
const answer = await client.generate({
  model: LanguageModel.Qwen4Max,
  messages: [{ role: 'user', content: 'Compare these two proposals.' }],
  reasoning: { effort: 'low', budgetTokens: 1024 },
});
```

The catalog includes Qwen4 Max, Qwen4 35B A3B, the retired Token Plan preview aliases, the Qwen3.8, 3.7, 3.6 and 3.5 generation families and their still-documented snapshots, and selected older Max, Plus, Flash, VL and Coder models. Aliases and dated snapshots are passed to Alibaba exactly as requested. Alibaba retired the Qwen4 Max Preview aliases on November 25, 2026 at 10:00 UTC+8 and routes those Token Plan requests to Qwen4 Max with standard credit consumption. Alibaba has scheduled selected Qwen3.5 Plus variants and Qwen3.5 397B for retirement on January 19, 2027. [Models](https://www.alibabacloud.com/help/en/model-studio/text-generation-model) · [Snapshots](https://www.alibabacloud.com/help/en/model-studio/newly-released-models) · [Token Plan](https://www.alibabacloud.com/help/en/model-studio/token-plan-product-updates) · [Retirement notice](https://www.alibabacloud.com/notice/detail?id=2217)

Use `client.listModels()` for supported modes and limits. The adapter accepts text and validates inline JPEG, PNG and WebP on vision models. On models that restrict structured output to non-thinking mode, `generateObject` and structured streaming disable thinking when no reasoning is requested. Some open-weight variants require streaming for thinking. The installed SDK uses JSON Object mode with final Zod validation for Qwen4 Max. Qwen4 counts reasoning and answer tokens together under an explicit `maxOutputTokens` limit. When you request reasoning and omit that limit, the client adds the thinking budget to its default answer allowance within the model limit. Qwen3.8 Chat Completions counts reasoning separately. [Chat API](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/qwen-api-via-openai-chat-completions) · [Thinking](https://www.alibabacloud.com/help/en/model-studio/deep-thinking) · [Structured output](https://www.alibabacloud.com/help/en/model-studio/qwen-structured-output)

## Structured output

Install Zod with `npm install zod`. Define the output as an object containing a Zod schema and pass it as the second argument to `generateObject` or `stream`.

```ts
import { z } from 'zod';

const schema = z.object({
  title: z.string().min(1),
  sentiment: z.enum(['positive', 'neutral', 'negative']),
  tags: z.array(z.string()),
  followUp: z.string().nullable(),
});

type Review = z.infer<typeof schema>;

const output = {
  schema,
  name: 'review_classification',
  description: 'Classify the review and suggest a follow-up if needed.',
};
const request = {
  model: LanguageModel.GPT62Sol,
  messages: [{ role: 'user' as const, content: 'Classify: Delivery was fast and the box was intact.' }],
};
const result = await client.generateObject(request, output);
const review: Review = result.object;
```

| Output option | What it does |
| --- | --- |
| `schema` | Required Zod schema. It defines the response shape and the final validation rules and infers the TypeScript result type. |
| `name` | Optional name for the output schema. Use a short identifier such as `review_classification`. |
| `description` | Optional explanation of what the result should represent. Put shape constraints in the schema and task instructions in the request. |

Common choices are `z.object` for records, nested objects for grouped fields, `z.enum` for fixed vocabularies, and `z.array` for lists. Wrap a list in an object, such as `{ items: z.array(itemSchema) }`, for portability. Prefer required nullable fields when a provider's strict mode cannot express omitted fields. Keep schemas representable as JSON Schema and check provider support for optional fields, references, unions, maps and advanced constraints. You can apply transformations that a provider cannot represent separately in application code. This API accepts Zod output schemas. The exported `jsonSchema` helper is available for AI SDK tooling, including tool inputs.

With OpenAI, the package automatically uses strict mode for supported schema shapes and disables it for incompatible shapes or fine-tuned models. The explicit request option `providerOptions.openai.strictJsonSchema` overrides that choice. Anthropic, Google and Kimi use their SDK schema paths. DeepSeek uses JSON object mode and passes schema guidance through the SDK. The completed object must pass the caller's Zod schema in every case.

A failed object can return `STRUCTURED_OUTPUT_ERROR`, `TRUNCATED_OUTPUT` or `CONTENT_FILTERED`. Read `error.structuredOutput` when present and `error.accounting?.entries` for diagnostics and known usage from failed attempts. Diagnostics report a failure kind, safe codes and paths, and whether previous output was available as repair context. They exclude received values and raw provider bodies. [OpenAI structured output constraints](https://developers.openai.com/api/docs/guides/structured-outputs)

## Streaming and conversation

```ts
const stream = client.stream(request, output);
try {
  for await (const event of stream.events) {
    if (event.type === 'text-delta') process.stdout.write(event.text);
  }
  const final = await stream.result;
  console.log(final.object, final.cost);
} catch (error) {
  // The iterator and result can both report a failure.
  await stream.result.catch(() => {});
  throw error;
}
```

Omit `output` to stream text. Treat deltas and partial data as provisional. Consume the iterator while the request runs and await the final result. Call `stream.cancel()`, abort the request signal or exit iteration early to cancel. Continue a conversation by appending the result's complete `messages` to the original messages before adding the next user turn. This preserves tool results and provider-specific conversation metadata.

## Retries, timeouts and cancellation

Set the policy on `createLlmClient({ providers, retries })`. Omitted options inherit the defaults exported as `defaultRetryPolicy`.

| Retry option | Default | Accepted values and behavior |
| --- | ---: | --- |
| `maxRetries` | 2 | Integer from 0 to 5. Counts additional attempts, so 2 allows up to 3 attempts. Use 0 for a single attempt. |
| `baseDelayMs` | 500 | Non-negative integer. Initial exponential backoff delay. |
| `maxDelayMs` | 10,000 | Non-negative integer. Caps calculated backoff. A longer provider `Retry-After` can exceed this cap. |
| `repairFromAttempt` | 2 | Integer of at least 2, using one-based attempt numbering. Controls when a failed structured response gets repair instructions. Set it above the total number of attempts to disable repair while preserving retries. |
| `maxRepairCharacters` | 32,000 | Positive integer. Limits the size of the complete previous response added to repair context. Oversized or truncated output is omitted in full. Safe diagnostics can still be sent. |

```ts
const client = createLlmClient({
  providers: [openaiAdapter({ apiKey })],
  defaults: { model: LanguageModel.GPT62Sol, timeoutMs: 30_000 },
  retries: {
    maxRetries: 2,
    baseDelayMs: 250,
    maxDelayMs: 3_000,
    repairFromAttempt: 2,
    maxRepairCharacters: 8_000,
  },
});

const controller = new AbortController();
const result = await client.generate({
  messages: [{ role: 'user', content: 'Summarize this report.' }],
  timeoutMs: 15_000,
  signal: controller.signal,
});
```

The SDK's retries are disabled. The client retries failures marked retryable by the provider SDK and eligible structured output failures. It uses the greater of the exponential backoff and a valid `Retry-After` value (seconds or an HTTP date). Repair uses the same model and the original task along with safe diagnostics. Invalid requests and content filtering do not trigger a retry. The client stops retrying once a tool has run, a stream event has been emitted or an image has been generated. Errors retain known usage from earlier attempts and images.

A single `timeoutMs` covers calls, waits, tools and repairs. Text and structured requests use 60,000 ms by default, overridable on the client or request. Image generation uses its own request `timeoutMs` and the same 60,000 ms default. An abort stops pending waits as well. Pass the tool's `abortSignal` to dependencies that support it, and use idempotency for external effects. Stable `LlmError` codes include `TIMEOUT`, `ABORTED`, `PROVIDER_ERROR` and `TOOL_ERROR`. When available, `upstreamStatus`, `retryAfterMs` and `accounting` help diagnose a failure. Read `accounting` explicitly, as it is not enumerable.

Other text defaults include `model`, `system`, `maxOutputTokens` (4,096), `maxSteps` (5), `temperature` and `reasoning`. Request values override client defaults. Model capabilities determine whether a temperature or reasoning control is accepted. Use `providerOptions` only for documented adapter-specific options.

## Files, images and tools

Send bytes with a MIME type. The client validates the request before calling a provider. For example, Gemini can summarize a PDF and OpenAI Responses can receive a DOCX directly.

```ts
import { readFile, writeFile } from 'node:fs/promises';
import { ImageModel, tool } from '@baiq-bq/llmclient';

const pdf = await client.generate({
  model: LanguageModel.Gemini4Hydrogen,
  messages: [{ role: 'user', content: 'Summarize the PDF.' }],
  files: [{ bytes: await readFile('report.pdf'), mediaType: 'application/pdf' }],
});

const image = await client.generateImage({
  model: ImageModel.GPTImage26Flare,
  prompt: 'An illustrated library',
  size: '1024x1024',
});
await writeFile('library.png', image.images[0]!.bytes);

const answer = await client.generate({
  model: LanguageModel.GPT62Sol,
  messages: [{ role: 'user', content: 'What does product P-42 cost?' }],
  tools: {
    getPrice: tool({
      description: 'Look up the current price by product ID.',
      inputSchema: z.object({ productId: z.string() }),
      execute: async ({ productId }) => ({ productId, amount: 29.9, currency: 'EUR' }),
    }),
  },
});
console.log(answer.toolResults);
```

Configure the providers used by these examples. PDF is supported by qualifying OpenAI, Anthropic and Gemini text models. Other document types, such as DOCX and XLSX, require a matching OpenAI Responses capability. The package does not convert files, fetch URLs or resolve remote IDs. If validation returns `UNSUPPORTED_CAPABILITY`, inspect `details.reasons` and `details.validModels`. The alternatives satisfy the entire request and flag whether their provider is configured.

For image editing, pass references as `files` with an image MIME type. Image models are a separate catalog. Use supported pixel dimensions with OpenAI or an `aspectRatio` with Google and xAI. The client sends each requested image in a separate call within a shared deadline. `maxSteps` limits model steps for tools, including the final answer. Multiple tools can run in one step.

## Usage and pricing

Results expose `usage`, `usageComplete`, `cost` and `entries`. Each language model entry includes the SDK's `responseId` when available. `cacheWriteTokens` is the total, including the subsets reported in `cacheWrite1hTokens` and `cacheWrite12hTokens`. `cacheWriteUnclassifiedTokens` counts writes whose lifetime could not be determined. `explicitCachedInputTokens` is part of `cachedInputTokens`. `thinkingOutputTokens` includes the answer when the model uses a separate tariff for its thinking mode. The cost calculation prices each token once, including reasoning already counted in output. The estimate can be `known`, `partial` or `unknown`. `estimatedUsd: null` means there is no known subtotal.

xAI returns the amount it charged for each inference request, including applicable discounts and server-side tools. llmclient exposes it as the integer `cost.billedUsdTicks`, in units of 0.0000000001 USD. The result includes a billed total when all its attempts report a billed amount. `estimatedUsd` uses that charge in place of the catalog estimate when the caller has no applicable custom rates. [xAI cost tracking](https://docs.grok.com/developers/cost-tracking)

Override prices per client. Rates merge by model and individual field, and zero is valid. `longContext: null` removes a built-in long-context tier. For models with multiple context boundaries, use `contextTiers` with ascending `minimumInputTokens` values. A custom list replaces the set of thresholds and merges rate fields at matching thresholds. Set it to `null` to remove those tiers. Each tier inherits unspecified rates from the standard tier. Token prices use USD per million tokens, and flat image rates use USD per image.

```ts
const pricedClient = createLlmClient({
  providers: [openaiAdapter({ apiKey })],
  pricing: {
    [LanguageModel.GPT62Sol]: {
      rates: { input: 1.8, cachedInput: 0 },
      longContext: { rates: { input: 3.6, cachedInput: 0 } },
      source: 'Our provider agreement',
    },
    [ImageModel.GPTImage26Flare]: { rates: { image: 0.08, inputImage: 0.002 } },
  },
});
```

A flat rate covers the corresponding image charge without adding token rates. Match the override to the provider, quality, resolution and region. Review `entries[].cost.appliedPricing` for rate provenance and `entries[].cost.missing` for missing cost components.

### Record the cost of a call

Agents can use the packaged [cost integration guide](skills/llmclient/references/cost-accounting.md) to choose between direct providers and OpenRouter and implement a per-attempt ledger.

Reserve a unique operation ID before sending a request. Use that same ID when recording the result. The example uses an existing `client` and an application-owned storage function. Implement the storage function as a transactional upsert. If you store attempts in a separate table, key them by operation ID, attempt and step.

```ts
import { LanguageModel, LlmError, type Accounting, type AccountingEntry } from '@baiq-bq/llmclient';

type CostRecord = {
  operationId: string;
  customerId: string;
  model: string;
  startedAt: string;
  outcome: 'completed' | 'failed';
  usageComplete: boolean;
  cost: Accounting['cost'];
  attempts: Pick<AccountingEntry, 'attempt' | 'step' | 'responseId' | 'usage' | 'cost'>[];
};

async function generateForCustomer(
  operationId: string,
  customerId: string,
  prompt: string,
  saveCost: (record: CostRecord) => Promise<void>,
) {
  const model = LanguageModel.GPT62Sol;
  const startedAt = new Date().toISOString();
  const record = (outcome: CostRecord['outcome'], accounting?: Accounting) => saveCost({
    operationId, customerId, model, startedAt, outcome,
    usageComplete: accounting?.usageComplete ?? false,
    cost: accounting?.cost ?? { currency: 'USD', status: 'unknown', estimatedUsd: null },
    attempts: (accounting?.entries ?? []).map(({ attempt, step, responseId, usage, cost }) => ({
      attempt, step, responseId, usage, cost,
    })),
  });

  let result;
  try {
    result = await client.generate({ model, messages: [{ role: 'user', content: prompt }] });
  } catch (error) {
    await record('failed', error instanceof LlmError ? error.accounting : undefined);
    throw error;
  }
  await record('completed', result);
  return result.text;
}
```

For streaming, consume the events and pass the final `await stream.result` to the same recorder. A generation failure can still have billable attempts in `LlmError.accounting`. A failure to save the ledger should retry the write with the same operation ID. Resending the request can create another provider charge.

Use the operation total for reporting and the attempts for auditing. The total already includes the attempts, and `estimatedUsd` already includes the provider-reported charge when it applies. Persist `cost.appliedPricing` and `cost.missing` on each attempt along with all usage counters. Keep billed ticks as integers and OpenRouter amounts in `billedUsd` as decimal strings.

### Interpret the recorded amounts

- **Known** covers the reported usage at its applied rates or a provider-reported amount. A reported zero is a valid amount. A known estimate uses the rate snapshot and can differ from the final invoice.
- **Partial** carries the priced subtotal. Keep the missing components pending until they can be resolved.
- **Unknown** carries a null amount. Preserve the operation for reconciliation.
- **Provider-reported** amounts are available in `billedUsdTicks` for eligible xAI responses. Divide by 10,000,000,000 for USD. Store the integer separately from the estimate, including when a custom tariff is configured.

Reconcile provider spending at the granularity available from the billing report. For a predictable customer charge, apply your own versioned tariff and retain provider costs for reconciliation. [OpenAI Costs API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/costs) · [Claude usage and costs](https://platform.claude.com/docs/en/manage-claude/usage-cost-api) · [Google Cloud Billing export](https://cloud.google.com/billing/docs/how-to/export-data-bigquery) · [xAI usage and costs](https://docs.grok.com/developers/rest-api-reference/management/billing)

## Text model pricing

Standard on-demand rates in USD per million tokens. Snapshot reviewed on **2026-12-22**. A dash means that the package does not apply a rate for that field. The table shows base rates. The cost recorder applies supported billing adjustments and records them on each attempt in `cost.appliedPricing.tokenPricing`. Account-specific charges and discounts can require verified overrides or invoice reconciliation.

| Provider and models | Input | Output | Cache read | Cache write |
| --- | ---: | ---: | ---: | ---: |
| OpenAI GPT-6.3 Astra, GPT-6.2 Astra | 8 | 40 | 0.4 | 10 |
| OpenAI GPT-6.2 Sol | 2 | 10 | 0.1 | 2.5 |
| OpenAI GPT-6 Astra | 10 | 50 | 1 | 12.5 |
| OpenAI GPT-6.1 Sol | 2 | 10 | 0.1 | 2.5 |
| OpenAI GPT-6.1 Terra | 1 | 5 | 0.05 | 1.25 |
| OpenAI GPT-6 Luna | 0.1 | 0.5 | 0.01 | 0.125 |
| Anthropic Claude Fable 5.2, Mythos 5.2 | 8 | 40 | 0.2 | 10 |
| Anthropic Claude Fable 5.1, Mythos 5.1 | 10 | 50 | 0.25 | 12.5 |
| Anthropic Claude Opus 5.6, 5.5 | 4 | 20 | 0.2 | 5 |
| Anthropic Claude Opus 5 | 5 | 25 | 0.5 | 6.25 |
| Anthropic Claude Sonnet 5.6, 5.5 | 2 | 10 | 0.1 | 2.5 |
| Anthropic Claude Sonnet 5 | 2 | 10 | 0.2 | 2.5 |
| Anthropic Claude Haiku 5.5 | 0.1 | 0.5 | 0.01 | 0.125 |
| Anthropic Claude Haiku 4.5 | 1 | 5 | 0.1 | 1.25 |
| Google Gemini 4 Carbon, 4 Argon | 4 | 20 | 0.2 | — |
| Google Gemini 4 Neon | 3 | 15 | 0.15 | — |
| Google Gemini 4 Hydrogen | 1.5 | 7.5 | 0.075 | — |
| Google Gemini 3.8, 3.7, 3.6 and 3.5 Flash | 0.75 | 3.75 | 0.075 | — |
| Google Gemini 3.5 Flash Lite | 0.3 | 2.5 | 0.03 | — |
| Google Gemini 3.1 Flash Lite | 0.25 | 1.5 | 0.025 | — |
| Google Gemini 3.1 Pro Preview | 2 | 12 | 0.2 | — |
| Google Gemini 3 Flash Preview | 0.5 | 3 | 0.05 | — |
| xAI Grok 4.7, 4.6 | 2 | 6 | 0.5 | — |
| xAI Grok 4.5 | 2 | 6 | 0.3 | — |
| xAI Grok 4.3, 4.20 Reasoning and Non-Reasoning | 1.25 | 2.5 | 0.2 | — |
| xAI Grok Build 0.1 | 1 | 2 | 0.2 | — |
| Kimi K3.1 Pro | 2 | 10 | 0.2 | 2 |
| Kimi K3.1 Pro Highspeed | 4 | 20 | 0.2 | 4 |
| Kimi K3 | 3 | 15 | 0.3 | 3 |
| DeepSeek Flash, off-peak | 0.15 | 0.60 | 0.003 | — |
| DeepSeek Flash, peak | 0.30 | 1.20 | 0.006 | — |
| DeepSeek V4 Pro, off-peak | 0.66 | 1.98 | 0.022 | — |
| DeepSeek V4 Pro, peak | 1.32 | 3.96 | 0.044 | — |
| Qwen4 Max, Singapore (5-minute write) | 1.50 | 4.50 | 0.075 | 1.875 |
| Qwen4 35B A3B, Singapore (5-minute write) | 0.06 | 0.36 | 0.003 | 0.075 |
| Mock | 0 | 0 | 0 | 0 |

Long-context tiers apply per request for applicable OpenAI, Anthropic Haiku 5.5, Gemini 3.1 Pro Preview and xAI models. Inspect `defaultPricing` for exact thresholds and rates. OpenAI's write rate in the table is for 30 minutes. The 12-hour rate is 2.5 times uncached input. The Anthropic write rate in the table is for five minutes. The one-hour rate is twice uncached input. Both longer rates apply when the provider reports that token split. Kimi uses the reported cache lifetime when available. Google routes Gemini 3.7 Flash to 3.8 Flash and 3.5 Flash to 3.6 Flash. Since December 15, 2026, Google routes Gemini 4 Argon to 4 Carbon. Google documents standard rates of $1.50 input, $7.50 output and $0.15 cached input for Gemini 3.8 and 3.6 Flash from January 1, 2027. The adapter applies the new rates after the published transition. The start time is ambiguous because Google gives a date without a time zone. The adapter leaves the affected rate unavailable on attempts within that transition window. [Google deprecations](https://aistudio.google.com/docs/deprecations)

[GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) supports Fast at twice the standard rates. Above 272,000 input tokens, standard rates for the entire call are $16 input, $60 output, $0.80 cache read and $20 / $40 for 30-minute / 12-hour writes per million tokens. The GPT-6.2 Astra and Sol Ultrafast promotion (3× until March 1, 2027, Pacific time, then 6×) applies only to those two models.

[Gemini 4 cache writes](https://aistudio.google.com/docs/caching#gemini-4-caching-pricing-changes) become billable on January 12, 2027 at 1.25× the service tier input rate. Standard rates per million writes are $5 for Carbon and Argon, $3.75 for Neon and $1.875 for Hydrogen. The adapter leaves the write rate unresolved across the date transition. When the SDK omits the write count, the estimate retains the standard input component at the applicable tier and flags the missing surcharge as `cacheWrite`. Reconcile that subtotal against billing. Custom rates can require the full split.

On native DeepSeek endpoints, the adapter uses the published rate band for the attempt. The `deepseek-flash` ID now serves V4.1-Flash-1214. Peak hours are 01:00–04:00 and 06:00–10:00 UTC on weekdays, excluding Chinese public holidays. The adapter includes the verified 2026 and 2027 holiday schedules. Use an override if a band cannot be resolved, for example when a call crosses the boundary or uses a proxy with its own rates.

OpenAI applies supported Fast, Flex and Ultrafast rates using the returned service tier, and applies the published premium for eligible models on the US and EU processing endpoints. Anthropic applies confirmed Fast rates and the US inference premium. Gemini uses the confirmed Flex or Priority tier when supported by the model. The xAI token estimate includes the US endpoint premium when the billed amount is unavailable. [OpenAI service tiers](https://developers.openai.com/api/docs/pricing) · [Anthropic Fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode) · [Google service tier pricing](https://aistudio.google.com/docs/pricing)

Official pricing: [OpenAI](https://developers.openai.com/api/docs/pricing), [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [Google](https://aistudio.google.com/docs/pricing), [xAI](https://docs.x.ai/developers/pricing), [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) and [Kimi](https://platform.kimi.ai/docs/pricing/chat).

**Qwen on Alibaba Cloud Model Studio.** The December 17, 2026 snapshot uses standard Singapore pay-as-you-go rates where verified. Qwen4 Max is $1.50 input, $4.50 output, $0.075 cache read, $1.875 five-minute cache write and $3 one-hour cache write per million tokens, Qwen3.8 Max is $2 and $6, and Qwen3.8 Flash and Omni Flash are $0.15 input, $0.47 output and $0.016 cache read per million tokens. Qwen3.8 Max implicit cache reads are $0.25, explicit reads are $0.17 and explicit writes are $2.50. Flash explicit cache creation is $0.20. Qwen4 35B A3B is $0.06 input, $0.36 output, $0.003 cache read, $0.075 for five-minute cache writes and $0.12 for one-hour writes. Qwen3.7 Plus starts at $0.40 input and $1.60 output. Flash, Plus, VL and Coder tiers vary by model and input count. Qwen Plus uses a separate output rate for thinking mode. Modality-dependent rates and unverified regional or Token Plan rates can require overrides. The known subtotal is retained when a rate is unavailable. [Model Studio prices](https://www.alibabacloud.com/help/en/model-studio/model-pricing) · [Cache billing](https://www.alibabacloud.com/help/en/model-studio/context-cache)

## Image pricing

| Models | Built-in pricing |
| --- | --- |
| Grok Imagine Image | $0.02 per generated image and $0.002 per input image |
| Grok Imagine Image 2.0 | At 1K / 1.5K / 2K, $0.04 / $0.05 / $0.06 for low and $0.06 / $0.07 / $0.08 for medium. Input images cost $0.01 each. |
| Grok Imagine Image Quality alias | Image 2.0 low-quality rates apply. |
| OpenAI GPT Image | $5 per million text input tokens, $8 per million image input tokens and $30 per million image output tokens on the direct Images API. |
| Google Nano Banana / Gemini image models | Separate text and image token rates where the provider reports modality usage. See `defaultPricing`. |
| Mock | $0 |

For xAI Image 2.0, the provider-reported charge covers `quality: "auto"`. If the response lacks a charge, the estimate can retain just the input image subtotal. The retired `grok-imagine-image-quality` alias is retained for compatibility. [xAI migration notice](https://docs.x.ai/developers/migration/imagine-image-quality-nov-2)

Google retired `gemini-3.1-flash-image-preview` on June 25, 2026. Its identifier remains available without an inferred replacement rate. Google Nano Banana 3 is available as `ImageModel.GeminiNanoBanana3`. Standard image output costs $30 per million image tokens, with published examples of $0.0336 at 1K, $0.0504 at 2K, $0.113 at 4K and $0.3402 at 8K. Google bills input and text output separately. [Nano Banana 3 pricing](https://aistudio.google.com/docs/pricing#gemini-nano-banana-3)

## Text embeddings

An embedding is a vector representing the meaning of an input. Use it for semantic search, retrieval for RAG, clustering or classification. For search, split your corpus into passages, embed them and store the vectors with the source text and model metadata. Embed the query into the same space and use your vector store to find the nearest passages. Call `embed` for one text and `embedMany` for a list. Both take an explicit embedding model and return its ID, vector dimensions, usage and estimated cost. `embedMany` returns one vector per input in the same order. The client splits larger lists into provider calls, retries failed batches under one deadline, and records usage from successful batches if a later batch fails. Pass an `AbortSignal` to cancel.

Use the existing OpenAI and Google adapters or import `voyageAdapter` and `deepinfraAdapter` from their respective provider subpaths. Voyage AI and DeepInfra use HTTP directly with an explicit API key. Use `EmbeddingModel`, `embeddingModelCatalog` and `client.listEmbeddingModels()` for IDs, capabilities, and configuration status.

```ts
import { createLlmClient, EmbeddingModel } from '@baiq-bq/llmclient';
import { voyageAdapter } from '@baiq-bq/llmclient/providers/voyage';

const client = createLlmClient({ providers: [voyageAdapter({ apiKey })] });
const documents = await client.embedMany({
  model: EmbeddingModel.Voyage4Lite,
  values: ['The library closes at six.', 'The museum closes at eight.'],
  inputType: 'document',
  dimensions: 1024,
});
const query = await client.embed({
  model: EmbeddingModel.Voyage4,
  value: 'When does the library close?',
  inputType: 'query',
  dimensions: documents.dimensions,
});
```

Keep model and dimension metadata with your index. Rebuild it when changing to an incompatible embedding space, even if dimensions match. Voyage documents a shared space for `voyage-4-lite`, `voyage-4` and `voyage-4-large` when using the same dimensions. Check `dimensions` and `inputType` capabilities before passing these options. Use task instructions in the text for Gemini Embedding 2. [Voyage model guide](https://docs.voyageai.com/docs/embeddings) · [Gemini embeddings guide](https://ai.google.dev/gemini-api/docs/embeddings)

Start with `EmbeddingModel.TextEmbedding3Small` on OpenAI or `EmbeddingModel.GeminiEmbedding2` on Google when you already configure those providers. Voyage's 4 family provides general multilingual retrieval, with dedicated code, legal and finance alternatives. DeepInfra hosts three Qwen3 Embedding sizes as well as BGE, E5, NVIDIA Nemotron and Sentence Transformers models. Select a model with `EmbeddingModel` or its exact catalog ID.

```ts
import { createLlmClient, EmbeddingModel } from '@baiq-bq/llmclient';
import { deepinfraAdapter } from '@baiq-bq/llmclient/providers/deepinfra';

const client = createLlmClient({ providers: [deepinfraAdapter({ apiKey })] });
const { embedding, model, dimensions } = await client.embed({
  model: EmbeddingModel.Qwen3Embedding8B,
  value: 'Where can I find the library opening hours?',
});
```

This example uses a DeepInfra API key. The Qwen chat adapter uses a separate Alibaba Cloud Model Studio key.

The catalog includes hosted Voyage text, contextualized and multimodal embedding models and 30 public DeepInfra embedding models. Both methods accept text and return dense vectors. Each input to a Voyage contextualized model is sent as a single independent text. Each provider enforces its tokenizer limits. Some DeepInfra endpoints truncate long inputs, so pre-chunk text to fit the model limit. [Voyage lifecycle](https://docs.voyageai.com/docs/choose-a-model) · [DeepInfra catalog](https://deepinfra.com/models/embeddings) · [DeepInfra catalog, page 2](https://deepinfra.com/models/embeddings/2)

### Embedding pricing

Standard paid text rates in USD per million input tokens, reviewed December 10, 2026. Per-model rates and sources are available in `defaultPricing`. Estimates use reported tokens. If a response omits usage, cost is unknown for that call. Free allowances, credits, priority tiers and asynchronous Batch API discounts are account or endpoint specific. Use a client pricing override when those rates apply.

- **OpenAI** `text-embedding-3-small` costs $0.02. `text-embedding-3-large` costs $0.13. [Small](https://developers.openai.com/api/docs/models/text-embedding-3-small) · [Large](https://developers.openai.com/api/docs/models/text-embedding-3-large)
- **Google** `gemini-embedding-2` costs $0.20 for text. `gemini-embedding-001` costs $0.15 and is scheduled to retire on May 14, 2028. [Pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-embedding-2) · [Deprecations](https://ai.google.dev/gemini-api/docs/deprecations#embedding-models)
- **Voyage AI** `voyage-4-lite`, `voyage-4` and `voyage-4-large` cost $0.02, $0.06 and $0.12 respectively beyond their 200 million free standard API tokens. [Voyage pricing](https://docs.voyageai.com/docs/pricing)
- **DeepInfra** `Qwen/Qwen3-Embedding-8B` and `Qwen/Qwen3-Embedding-0.6B` cost $0.01 each. `Qwen/Qwen3-Embedding-4B` costs $0.02. [DeepInfra pricing and model catalog](https://deepinfra.com/models/embeddings)

## Extend or test the client

```ts
import { createLlmClient, defineProvider } from '@baiq-bq/llmclient';
import type { LanguageModel as SdkLanguageModel } from 'ai';

declare const model: SdkLanguageModel;
const customProvider = defineProvider({
  id: 'acme',
  models: {
    chat: {
      capabilities: {
        images: false, structuredOutput: true, streaming: true, tools: true,
        maxOutputTokens: 8192,
      },
    },
  },
  resolveModel: () => model,
});
const extended = createLlmClient({
  providers: [customProvider],
  pricing: { 'acme:chat': { rates: { input: 1, output: 2 } } },
});
const result = await extended.generate({
  model: 'acme:chat',
  messages: [{ role: 'user', content: 'Hello' }],
});
```

`defineProvider` registers an external AI SDK V4 model or an adapter with its own image models, reasoning options and accounting. Literal model IDs receive TypeScript autocomplete. Verify capability declarations before accepting files or enabling tools. `options.models`, `options.imageModels` and `options.embeddingModels` can register additional models on a configured adapter. An external embedding-only adapter implements `embedText` and can declare its own `embeddingModels`.

Use `mock.text`, `mock.object`, or `mock.generateObject(schema)` for offline tests. Mock output is validated against the same Zod schema and incurs zero cost. Mock image generation returns a fixed 1×1 PNG. `EmbeddingModel.Mock` produces deterministic vectors at zero cost for offline tests. The mock does not execute tools, so test real provider contracts with a simulated transport. [Compile-only examples](https://github.com/baiq-bq/llmclient/blob/main/examples/use-cases.ts)

## Development and license

Run `npm ci` and `npm run check` for type checking, simulated transport tests, builds and ESM/CommonJS verification. See the [release guide](https://github.com/baiq-bq/llmclient/blob/main/docs/releases.md) and [maintainer agent instructions](https://github.com/baiq-bq/llmclient/blob/main/AGENTS.md).

[MIT License](https://github.com/baiq-bq/llmclient/blob/main/LICENSE).
