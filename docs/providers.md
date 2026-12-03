# AI providers

ADI does not need an AI provider. The native engine chooses themes, lays out designs, writes fallback copy from a built-in copy bank, and draws procedural vector art on its own. Providers are optional additions for three things: better copy, generated raster images, and written descriptions of reference images.

## Honest status

The provider adapters are written with `fetch` against each vendor's documented HTTP API and are unit-tested with mocked HTTP responses (`tests/unit/assets-providers.test.ts`). **They have not been exercised against the live vendor APIs in this repository's test run.** Request and response shapes may need adjustment when a vendor changes its API, and default model names may go out of date. Treat provider support as implemented but not live-verified, test it with your own key before relying on it, and override the model with `ADI_LLM_MODEL` / `ADI_IMAGE_MODEL` (or the dashboard) if a default is no longer offered.

Every provider path has a fallback, so a failing provider degrades a result instead of failing the tool call (details below).

## The abstraction

Source: `packages/design-engine/src/providers.ts`. Two small interfaces, no vendor SDKs:

```ts
interface LlmProvider   { id: string; model: string; complete(req: { system?, prompt, images?, json?, maxTokens?, signal? }): Promise<string> }
interface ImageProvider { id: string; model: string; generate(req: { prompt, width, height, signal? }): Promise<{ data: Buffer; mime: string }> }
```

`ProviderRegistry` resolves the active text provider and image provider for each call: settings saved in the database first, environment variables second. One text provider and one image provider are active at a time. Requests time out after 120 seconds.

## Supported providers and defaults

Text (LLM) providers:

| Provider id | Default model | Default base URL | Endpoint used | Key |
|---|---|---|---|---|
| `openai` | `gpt-4o-mini` | `https://api.openai.com/v1` | `POST /chat/completions` | `OPENAI_API_KEY` |
| `anthropic` | `claude-sonnet-4-5` | `https://api.anthropic.com/v1` | `POST /messages` | `ANTHROPIC_API_KEY` |
| `gemini` | `gemini-2.5-flash` | `https://generativelanguage.googleapis.com/v1beta` | `POST /models/{model}:generateContent` | `GEMINI_API_KEY` or `GOOGLE_API_KEY` |
| `ollama` | `llama3.2` | `http://localhost:11434` | `POST /api/chat` | none |
| `openai-compatible` | `default` | `http://localhost:8000/v1` | `POST /chat/completions` | `ADI_LLM_API_KEY` (optional) |

Image providers:

| Provider id | Default model | Endpoint used | Key |
|---|---|---|---|
| `openai` | `gpt-image-1` | `POST /images/generations` | `OPENAI_API_KEY` |
| `gemini` | `gemini-2.5-flash-image` | `POST /models/{model}:generateContent` (image response) | `GEMINI_API_KEY` or `GOOGLE_API_KEY` |
| `openai-compatible` | `default` | `POST /images/generations` | `ADI_IMAGE_API_KEY` (optional) |

`openai-compatible` covers anything that speaks the OpenAI chat completions or images dialect: vLLM, LM Studio, Together, Groq, Qwen through DashScope's compatible mode, and similar. Set the base URL and the model name; `default` is only a placeholder.

A provider counts as configured when it has an API key. `ollama` and `openai-compatible` count as configured without a key.

Image sizes: OpenAI-style providers are asked for `1536x1024`, `1024x1536` or `1024x1024` depending on the aspect ratio of the canvas. Gemini is given the aspect ratio in the prompt. The result is placed with `cover` fit, so it is cropped to the artboard.

## What providers are used for

| Use | Tool(s) | Provider | When it runs | Without a provider |
|---|---|---|---|---|
| Graphic copy | `create_graphic`, `create_social_media_design`, `create_advertisement`, `create_poster`, `create_banner` | text | Only when `content.headline` is not given. The model returns headline, subheadline, cta, eyebrow and brand; fields you passed win. | Copy is picked from the built-in copy bank by keywords in the description. |
| Website copy | `create_landing_page`, `create_website_design`, `create_ui_design` (web types) | text | Only when `content` is empty. The model writes hero, features and cta text. Other sections keep engine copy. | Engine-written copy for the detected domain. |
| Image generation | any graphic create tool with `generate_image: true`; `create_illustration` with `generate_image: true` | image | On request. The prompt is built from the description and style, with "no text, no logos, no watermarks" added for layouts. | Native procedural vector art, with a note. |
| Reference description | `analyze_design_reference` | text (vision) | When a text provider is configured and the asset is not an SVG. Adds `description` (layout, typography, spacing, shape language, mood, under 120 words). | Palette, scheme, saturation, contrast, density and suggested theme are computed natively; a note explains that a description needs a vision-capable provider. |

Not used for: layout, theme selection, UI block composition, dashboard and mobile app content, inspection, editing, export, or background removal. Those are always native. Background removal in particular is a colour-key flood fill, not a provider call or an ML model.

Every result that used a provider says so in `notes` ("Copy written by openai (gpt-4o-mini).", "Image generated by ...").

## Fallback behaviour

| Situation | Result |
|---|---|
| No text provider configured | Native copy. No error. |
| Text provider call fails or returns unparsable output | Native copy, plus a note: "The <provider> provider could not write copy (...); the built-in copy was used instead." |
| `generate_image: true` with no image provider | Native vector art, plus a note explaining how to configure one. |
| Image provider call fails | Native vector art, plus a note with the error. |
| Vision description fails | The analysis is returned without `description`; `description_error` holds the reason. |

Provider errors surface as `provider_unavailable` only inside these notes. Design creation itself does not fail because of a provider.

## Configuring with environment variables

Simplest: set a vendor key and the provider is picked automatically.

```bash
export OPENAI_API_KEY=sk-...        # text and images through OpenAI
# or
export ANTHROPIC_API_KEY=sk-ant-... # text through Anthropic
export GEMINI_API_KEY=...           # text and images through Gemini
```

When several keys are present, the text provider is chosen in the order anthropic, openai, gemini, ollama, and the image provider in the order openai, gemini. Choose explicitly with `ADI_LLM_PROVIDER` and `ADI_IMAGE_PROVIDER`.

Local model through Ollama:

```bash
export OLLAMA_BASE_URL=http://localhost:11434
export ADI_LLM_MODEL=llama3.2
```

Any OpenAI-compatible endpoint, here Qwen through DashScope's compatible mode:

```bash
export ADI_LLM_PROVIDER=openai-compatible
export ADI_LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
export ADI_LLM_API_KEY=sk-...
export ADI_LLM_MODEL=qwen-plus
```

For the stdio MCP server, put these variables in the `env` block of the client configuration (see [mcp.md](mcp.md)). All variables are listed in [configuration.md](configuration.md).

## Configuring in the dashboard or over REST

Dashboard: open Providers, choose a provider, enter the model (optional), base URL (optional) and API key, and save. Saved settings override environment variables and take effect at once.

REST (admin key required):

```bash
# read the current status (keys are masked)
curl -s http://localhost:8787/v1/providers -H "Authorization: Bearer $ADI_KEY"

# set the text provider
curl -s -X PUT http://localhost:8787/v1/providers \
  -H "Authorization: Bearer $ADI_KEY" -H "Content-Type: application/json" \
  -d '{"llm": {"provider": "anthropic", "model": "claude-sonnet-4-5", "apiKey": "sk-ant-..."}}'

# set an OpenAI-compatible image provider
curl -s -X PUT http://localhost:8787/v1/providers \
  -H "Authorization: Bearer $ADI_KEY" -H "Content-Type: application/json" \
  -d '{"image": {"provider": "openai-compatible", "baseUrl": "http://localhost:8000/v1", "model": "my-image-model"}}'

# remove a saved setting (falls back to the environment)
curl -s -X PUT http://localhost:8787/v1/providers \
  -H "Authorization: Bearer $ADI_KEY" -H "Content-Type: application/json" \
  -d '{"llm": null}'
```

Body: `{ "llm"?: { "provider", "model"?, "apiKey"?, "baseUrl"? } | null, "image"?: { ... } | null }`. Omitting `apiKey` when updating the same provider keeps the stored key, so a client never has to send the key back.

Status response (`GET /v1/providers`, also returned by `get_design_capabilities` with `{"section":"providers"}`):

```json
{
  "llm": { "provider": "anthropic", "model": "claude-sonnet-4-5", "apiKey": "sk-a...9xQ2", "configured": true, "source": "settings" },
  "image": { "configured": false },
  "supported": { "llm": ["openai", "anthropic", "gemini", "ollama", "openai-compatible"], "image": ["openai", "gemini", "openai-compatible"] },
  "native": { "graphics": true, "illustration": "procedural vector art (always available)", "backgroundRemoval": "colour-key flood fill (always available)" }
}
```

`source` is `settings` (saved in the database) or `env`.

## How keys are stored

Keys saved through the API are encrypted with AES-256-GCM before they are written to the `settings` table. The encryption key is derived from `ADI_SECRET`. Keys are never returned: status shows the first and last four characters only. If `ADI_SECRET` changes, stored keys can no longer be decrypted and must be entered again. Keys given as environment variables are not stored.

## Adding a provider

1. Add the id to `LLM_PROVIDERS` or `IMAGE_PROVIDERS` and a `DEFAULTS` entry (model, base URL) in `packages/design-engine/src/providers.ts`.
2. Add a branch in `createLlm` or `createImageProvider` that builds the request with `call(...)` and extracts the text or image from the response.
3. If it should be picked up from an environment variable, extend `fromEnv`.
4. Add a unit test with a mocked `fetch` next to the existing provider tests.

If the service speaks the OpenAI dialect, no code is needed: use `openai-compatible`.

## Notes on models

- For copy, any model that reliably returns a JSON object works. The adapter asks for JSON mode where the API has one and otherwise extracts the first JSON object from the reply.
- For `analyze_design_reference` the text model must accept image input. With a text-only model the description fails and the native analysis is returned.
- Text providers are called with a 1500 token limit for copy and 400 for reference descriptions.
