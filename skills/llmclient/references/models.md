# Models and adapters

List every supported identifier and the pricing snapshot from the installed package:

```bash
node --input-type=module -e 'import { LanguageModel, ImageModel, EmbeddingModel, pricingVersion } from "@baiq-bq/llmclient"; console.log({ pricingVersion, text: LanguageModel, image: ImageModel, embedding: EmbeddingModel })'
```

Use the installed `modelCatalog`, `imageModelCatalog`, `embeddingModelCatalog` and `defaultPricing` for exact capabilities and rates. Import each adapter from a subpath of `@baiq-bq/llmclient`.

| Provider | Adapter subpath | Installable SDK | Models to start with |
| --- | --- | --- | --- |
| OpenAI | `providers/openai` | `@ai-sdk/openai` | `GPT62Sol` for general work, `GPT6Luna` for focused tasks, `GPT63Astra` for demanding tasks, `GPTImage26Flare` or `GPTImage26Sunburst` for images, `TextEmbedding3Small` for embeddings |
| Anthropic | `providers/anthropic` | `@ai-sdk/anthropic` | `ClaudeSonnet56` for general work, `ClaudeHaiku55` for short requests, `ClaudeOpus56` or `ClaudeFable52` for harder tasks |
| Google | `providers/google` | `@ai-sdk/google` | `Gemini4Hydrogen` for general work, `Gemini4Neon` or `Gemini4Carbon` for harder tasks, `Gemini31FlashLite` for inexpensive short requests, `GeminiNanoBanana3` for images, `GeminiEmbedding2` for embeddings |
| xAI | `providers/xai` | `@ai-sdk/xai` | `Grok47` for text and `GrokImagineImage2` for images |
| DeepSeek | `providers/deepseek` | `@ai-sdk/deepseek` | `DeepSeekFlash` for text and vision, `DeepSeekV4Pro` for text |
| Kimi | `providers/kimi` | `@ai-sdk/moonshotai` | `KimiK31Pro` for text and vision, `KimiK31ProHighspeed` for latency-sensitive work |
| Qwen | `providers/qwen` | `@ai-sdk/alibaba` | `Qwen4Max` for reasoning, `Qwen4_35BA3B` for low-cost text and vision, `Qwen37Plus` for balanced workloads, `Qwen38Flash` for fast responses |
| OpenRouter | `providers/openrouter` | `@openrouter/ai-sdk-provider` | `OpenRouterGPT63Astra`, `OpenRouterGPT62Sol`, `OpenRouterClaudeSonnet56`, `OpenRouterClaudeOpus56`, `OpenRouterGemini38Flash`. [Use OpenRouter routes and record the billed amount](https://github.com/baiq-bq/llmclient#openrouter) |
| Voyage AI | `providers/voyage` | Direct HTTP | `Voyage4Lite` for indexing, `Voyage4` for queries in the same space at matching dimensions |
| DeepInfra | `providers/deepinfra` | Direct HTTP | `Qwen3Embedding8B` for multilingual embeddings |

Use a lower-cost compatible model first, then evaluate quality on representative inputs. Mythos requires provider approval. Gemini 4 synchronous output is capped at 65,536 tokens. The direct DeepSeek adapter selects peak or off-peak pricing when the published schedule resolves the rate for that attempt. Check the provider's rate for long context, cache retention, service tiers and image settings before quoting or budgeting a cost. [Official pricing sources and bundled rates](https://github.com/baiq-bq/llmclient#text-model-pricing)
