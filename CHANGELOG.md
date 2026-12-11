# Changelog

The [GitHub releases](https://github.com/baiq-bq/llmclient/releases) include version-specific notes and verification details.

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
