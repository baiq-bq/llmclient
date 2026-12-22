# Changelog

The [GitHub releases](https://github.com/baiq-bq/llmclient/releases) include version-specific notes and verification details.

## 0.12.0 · 2026-12-22

- Add Claude Sonnet 5.6 and Opus 5.6 on Anthropic and OpenRouter. Existing 5.5 IDs keep selecting their original models.
- Direct Anthropic rates per million tokens are $2 input and $10 output for Sonnet and $4 input and $20 output for Opus. Cache reads, five-minute writes and one-hour writes cost $0.10, $2.50 and $4 for Sonnet and $0.20, $5 and $8 for Opus.
- Both models always use adaptive thinking. Sonnet defaults to medium effort. Review [migration and retention requirements](https://platform.claude.com/docs/en/release-notes/overview) before switching.

### Provider review · 2026-12-22

- [Claude models](https://platform.claude.com/docs/en/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing) confirm 5.6 rates. [Opus 5.6 Fast](https://platform.claude.com/docs/en/build-with-claude/fast-mode) is limited to Google Cloud, outside the direct Claude API adapter.
- [OpenRouter Sonnet](https://openrouter.ai/anthropic/claude-sonnet-5.6) and [Opus](https://openrouter.ai/anthropic/claude-opus-5.6) use reported charges like [Astra](https://openrouter.ai/openai/gpt-6.3-astra), [Sol](https://openrouter.ai/openai/gpt-6.2-sol), [Flash](https://openrouter.ai/google/gemini-3.8-flash), [Sonnet 5.5](https://openrouter.ai/anthropic/claude-sonnet-5.5). See [usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting).
- [OpenAI models](https://developers.openai.com/api/docs/models), [Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra), [pricing](https://developers.openai.com/api/docs/pricing) retain the existing cache, context and image rates and March Ultrafast transition.
- [Google models](https://aistudio.google.com/docs/models), [deprecations](https://aistudio.google.com/docs/deprecations), [pricing](https://aistudio.google.com/docs/pricing), [caching](https://aistudio.google.com/docs/caching) list Helium outside this Claude update. Keep the existing Flash and Gemini 4 schedules. The Google SDK still omits cache write counts.
- No applicable changes found for registered [Grok models](https://docs.grok.com/developers/models), [pricing](https://docs.grok.com/developers/pricing), [Image 2.0](https://docs.grok.com/developers/models/grok-imagine-image-2.0), [DeepSeek peak and off-peak rates](https://api-docs.deepseek.com/quick_start/pricing/) or [Kimi models](https://platform.kimi.ai/docs/models), [pricing](https://platform.kimi.ai/docs/pricing/chat), [caching](https://platform.kimi.ai/docs/guide/context-caching).
- [Alibaba releases](https://www.alibabacloud.com/help/en/model-studio/newly-released-models), [pricing](https://www.alibabacloud.com/help/en/model-studio/model-pricing), [cache](https://www.alibabacloud.com/help/en/model-studio/context-cache) retain Singapore pricing for registered Qwen models. Regional and Token Plan exclusions still apply.
- No changes identified for registered embeddings across [Voyage text](https://docs.voyageai.com/docs/embeddings), [contextualized](https://docs.voyageai.com/docs/contextualized-chunk-embeddings), [multimodal](https://docs.voyageai.com/docs/multimodal-embeddings), [lifecycle](https://docs.voyageai.com/docs/choose-a-model), [pricing](https://docs.voyageai.com/docs/pricing), [DeepInfra page 1](https://deepinfra.com/models/embeddings), [page 2](https://deepinfra.com/models/embeddings/2). DeepInfra page 2 was available as a cached snapshot.

## 0.11.0 · 2026-12-17

- Add GPT-6.3 Astra on OpenAI and OpenRouter. Update AI SDK to 7.1.11 and refresh adapter test versions. Check types with TypeScript 7.0.2 and retain TypeScript 6 for tsup declaration builds.
- Preserve known charges for incomplete image and reasoning usage and for malformed Voyage and DeepInfra vectors. Mark missing Gemini 4 write usage as incomplete when paid writes take effect.
- Mark retired image IDs in the catalog while retaining their original identifiers.

### Provider review · 2026-12-17

- [OpenAI catalog](https://developers.openai.com/api/docs/models), [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) and [pricing](https://developers.openai.com/api/docs/pricing) confirm Astra 6.3 standard, long-context, cache and Fast rates. Keep 6.2 Ultrafast separate. Direct image and embedding rates remain unchanged.
- [OpenRouter Astra](https://openrouter.ai/openai/gpt-6.3-astra) joins [Sol](https://openrouter.ai/openai/gpt-6.2-sol), [Flash](https://openrouter.ai/google/gemini-3.8-flash) and [Sonnet](https://openrouter.ai/anthropic/claude-sonnet-5.5). Keep [reported charges](https://openrouter.ai/docs/cookbook/administration/usage-accounting) per attempt.
- [Google models](https://aistudio.google.com/docs/models), [deprecations](https://aistudio.google.com/docs/deprecations), [pricing](https://aistudio.google.com/docs/pricing) and [caching](https://aistudio.google.com/docs/caching) confirm Argon routing, the retired Flash image preview, January 1 Flash rates and January 12 Gemini 4 write charges. Google SDK 4.0.144 still omits the write split.
- [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) now serves V4.1-Flash-1214 with the same Flash ID and peak and off-peak rates.
- No further applicable rate changes identified for [Claude models](https://platform.claude.com/docs/en/models/overview) and [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Grok models](https://docs.grok.com/developers/models), [pricing](https://docs.grok.com/developers/pricing) and [Image 2.0](https://docs.grok.com/developers/models/grok-imagine-image-2.0), or [Kimi models](https://platform.kimi.ai/docs/models), [pricing](https://platform.kimi.ai/docs/pricing/chat) and [cache lifetimes](https://platform.kimi.ai/docs/guide/context-caching).
- [Alibaba releases](https://www.alibabacloud.com/help/en/model-studio/newly-released-models), [pricing](https://www.alibabacloud.com/help/en/model-studio/model-pricing) and [cache](https://www.alibabacloud.com/help/en/model-studio/context-cache) retain the Singapore Qwen schedule. Keep the existing regional and Token Plan exclusions.
- Retain the embedding rates after checking [Voyage text](https://docs.voyageai.com/docs/embeddings), [contextualized](https://docs.voyageai.com/docs/contextualized-chunk-embeddings), [multimodal](https://docs.voyageai.com/docs/multimodal-embeddings), [lifecycle](https://docs.voyageai.com/docs/choose-a-model), [pricing](https://docs.voyageai.com/docs/pricing) and both DeepInfra catalog pages ([1](https://deepinfra.com/models/embeddings), [2](https://deepinfra.com/models/embeddings/2)).

## 0.10.0

- Add OpenRouter as an optional language model provider and record its reported charge per attempt and operation. Preserve decimal precision and expose billed ticks where representable.
- Include a consumer-agent guide for choosing direct providers or OpenRouter and recording per-attempt costs.

## 0.9.0

- Apply published OpenAI, Anthropic and Gemini service tier rates and eligible US or EU inference premiums. Account for scheduled OpenAI and Gemini rate changes.
- Select the published peak or off-peak DeepSeek tariff for each attempt on the direct API.
- Price both Kimi K3 cache lifetimes and expand Qwen cache, context and thinking-mode pricing for the Singapore pay-as-you-go endpoint.
- Recover billable quantities from reported totals where possible and keep the priced subtotal when a usage breakdown or applicable rate is missing.

## 0.8.2

- Document how to store per-attempt costs, preserve rate and usage details, and reconcile incomplete records.

## 0.8.1

- Record exact xAI charges for Responses and image generation, including streaming and automatic image quality. Preserve caller-supplied rate estimates alongside the billed amount.

## 0.8.0

- Price reported cache-write lifetimes for OpenAI, Anthropic, Kimi and Qwen. Track explicit Qwen cache reads and their published rates where available.
- Estimate standard direct OpenAI and Gemini image costs from reported token usage by modality.
- Expose the SDK response identifier on language model accounting entries for traceability.

## 0.7.1

- Correct the published README to document `xhigh` support on Gemini 4 Neon and Hydrogen and refresh the representative model list and embedding review date.

## [0.7.0](https://github.com/baiq-bq/llmclient/releases/tag/v0.7.0) · 2026-12-10

- Add Qwen4 35B A3B for text and vision, and Gemini Nano Banana 3 for image generation and editing.
- Update Gemini 4 Carbon and Argon rates after introductory pricing ended, and use the Gemini 3.6 Flash rates for Google's redirected 3.5 Flash endpoint. Document the January 2027 Flash pricing changes.
- Add standard Singapore cache rates for Qwen3.8 Flash and token rates for Qwen3.8 Omni Flash. Record the Qwen4 Max Preview retirement and Google's Argon deprecation.
- Account for published Grok Imagine Image 2.0 resolution and quality tiers.
- Support `xhigh` reasoning on Gemini 4 Neon and Hydrogen. Update AI SDK to 7.1.4 and refresh the optional provider SDKs and development dependencies. The Google adapter now requires `@ai-sdk/google` 4.0.137 or later within v4.
- Link this changelog and GitHub releases from the npm README.

## [0.6.1](https://github.com/baiq-bq/llmclient/releases/tag/v0.6.1) · 2026-11-23

- Fix Qwen4 combined reasoning and answer limits and Qwen3.8 separate limits. Replay reasoning on tool follow-ups for Qwen3.8 Max snapshots and aliases.

## [0.6.0](https://github.com/baiq-bq/llmclient/releases/tag/v0.6.0) · 2026-11-23

- Add the optional Alibaba Cloud Qwen adapter and text embeddings from OpenAI, Google, Voyage AI and DeepInfra, plus offline mock embeddings.
- Support multiple context pricing tiers and preserve known costs when a rate is missing.

## [0.5.5](https://github.com/baiq-bq/llmclient/releases/tag/v0.5.5) · 2026-11-19

- Document the OpenAI SDK's Zod peer dependency for Yarn Plug'n'Play.

## [0.5.4](https://github.com/baiq-bq/llmclient/releases/tag/v0.5.4) · 2026-11-19

- Add baiq branding and installation instructions for npm, pnpm, Yarn and Bun.

## [0.5.3](https://github.com/baiq-bq/llmclient/releases/tag/v0.5.3) · 2026-11-19

- Package the consumer agent skill and MIT license. Expand the English documentation for structured output, retries, deadlines and cancellation.

## [0.5.2](https://github.com/baiq-bq/llmclient/releases/tag/v0.5.2) · 2026-11-19

- Retire the public Artifact Registry mirror and document npm as the public distribution channel.

## [0.5.1](https://github.com/baiq-bq/llmclient/releases/tag/v0.5.1) · 2026-11-19

- Automate public npm publication from GitHub Releases. Bring the repository catalog in sync with GPT-6.2 Astra, GPT-6.2 Sol and Gemini 4 Neon.

## [0.5.0](https://www.npmjs.com/package/@baiq-bq/llmclient/v/0.5.0)

- Establish the public stable package with configurable provider adapters, usage accounting and the GPT-6.2 and Gemini 4 Neon catalog.
