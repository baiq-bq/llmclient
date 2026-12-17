# Choose a provider and record costs

Use this guide when integrating llmclient into an application that attributes model costs to customers, jobs or features. Choose the route explicitly in the application configuration. A single client can serve both routes.

## Direct provider

Install the SDK for the provider you call, configure its adapter with that provider's key, and select a direct model ID such as `LanguageModel.GPT62Sol`. Configure each direct provider separately. llmclient uses the usage returned by the provider and prices it with the applicable catalog or application rates. When xAI reports a charge, it is available as `billedUsdTicks`, an integer in units of 0.0000000001 USD.

Use an application rate override only when you have a verified tariff or deliberately want a separate cost estimate. Write down its source and version in the `pricing` entry. Preserve any provider-reported amount alongside the estimate. A token rate needs a known token count or a count that can be derived from the returned usage.

## OpenRouter

Install `@openrouter/ai-sdk-provider`, configure `openrouterAdapter` with an OpenRouter key, and select a model ID starting with `openrouter:`. The same key can call OpenAI, Anthropic, Google and other model families listed by OpenRouter. The model slug identifies the model family. Use `providerOptions.openrouter.provider.only` with a verified OpenRouter provider slug if you need to restrict the hosting endpoint. Register additional slugs through the adapter's `models` option with their supported capabilities.

The adapter handles language generation, validated objects and streams. It exposes OpenRouter's `usage.cost` as `cost.billedUsd`, a USD decimal string. Store that string without converting it to a floating-point number. Store the reported string `"0"` when present. The operation includes a billed total when all its attempts have a reported charge. For BYOK, this field records the amount charged by OpenRouter. The upstream provider may issue a separate charge. [OpenRouter usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting)

## Record each operation and every attempt

1. Allocate an application operation ID before calling llmclient. Associate it with the customer and requested route and model.
2. Record the operation outcome, `attemptCount`, `usageComplete` and `cost`. For each item in `entries`, save `attempt`, `step`, `responseId`, the full `usage` object and the full `cost` object. This captures input and output tokens, cache reads and writes by lifetime, reasoning, image usage where applicable, the applied prices and their origins, and any missing component. Keep the provider response ID to reconcile the attempt.
3. Use a transactional upsert. If attempts are stored separately, use the tuple `(operationId, attempt, step)` as their unique key. For a database failure, retry the write with the same operation ID and payload. Reserve a new operation ID for a new application-level inference request.
4. For a stream, consume its events and use the final result. For a failed call, capture `LlmError.accounting` when available. It can contain charges from earlier retries, tool steps or an invalid structured response. Keep prompts, outputs, credentials and provider response bodies out of the cost records.
5. Use the operation total once. Use individual attempts for audit and reconciliation. Preserve `billedUsd` as decimal text and `billedUsdTicks` as an integer. When both are present they represent the same provider charge. Keep any application charge and its tariff version in separate fields.

When output totals are missing, the subtotal can include reported reasoning tokens. For Gemini 4 from January 12, 2027, a missing write count can leave the cache surcharge pending even if input and output totals are available. Reconcile the missing component before settling the operation. Adding a full invoice amount to a subtotal would charge the known portion twice.

Interpret `cost.status` as follows.

- `known` means the provider reported the charge or the configured prices cover the recorded usage. Check `billedUsd` or `billedUsdTicks` for the provider's reported amount. A known estimate can differ from the final invoice.
- `partial` means `estimatedUsd` holds the calculable subtotal. Keep the remainder pending and inspect `entries[].cost.missing`, the usage counters and the applied prices.
- `unknown` means `estimatedUsd` is null. Keep the attempt for reconciliation. A timeout or interrupted stream may still have incurred a charge.

## Example

The application supplies the two keys and a durable, idempotent recorder. If an operation only uses one route, install and configure only its adapter.

```ts
import { createLlmClient, LanguageModel, LlmError, type Accounting } from '@baiq-bq/llmclient';
import { openaiAdapter } from '@baiq-bq/llmclient/providers/openai';
import { openrouterAdapter } from '@baiq-bq/llmclient/providers/openrouter';

type Route = 'direct' | 'openrouter';
type CostRecord = {
  operationId: string;
  customerId: string;
  route: Route;
  model: string;
  startedAt: string;
  finishedAt: string;
  outcome: 'completed' | 'failed';
  accounting: Accounting;
};

function createCostTrackedGenerator(
  keys: { openai: string; openrouter: string },
  save: (record: CostRecord) => Promise<void>,
) {
  const client = createLlmClient({ providers: [
    openaiAdapter({ apiKey: keys.openai }),
    openrouterAdapter({ apiKey: keys.openrouter }),
  ] });

  return async (operationId: string, customerId: string, route: Route, prompt: string) => {
    const model = route === 'direct' ? LanguageModel.GPT62Sol : LanguageModel.OpenRouterGPT62Sol;
    const startedAt = new Date().toISOString();
    const record = (outcome: CostRecord['outcome'], accounting?: Accounting) => save({
      operationId, customerId, route, model, startedAt, finishedAt: new Date().toISOString(), outcome,
      accounting: {
        attemptCount: accounting?.attemptCount ?? 0,
        usage: accounting?.usage ?? {},
        usageComplete: accounting?.usageComplete ?? false,
        cost: accounting?.cost ?? { currency: 'USD', status: 'unknown', estimatedUsd: null },
        entries: accounting?.entries ?? [],
      },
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
  };
}
```

For `stream`, keep the same record function. Consume `stream.events` and pass the resolved `stream.result` to it. Use the same error path to save failed stream accounting. Generate the operation ID once at the application boundary and keep a copy of the pending record until the storage layer confirms the write.
