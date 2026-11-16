## Why

The only model provider is `ollama`. On a laptop without a GPU in Docker it generates a dashboard in two to four minutes, over the 120 s call limit, and a small local model often returns an incomplete dashboard. The owner wants to use a hosted model (first: `gemini-3.5-flash-lite` through Google's OpenAI-compatible endpoint). Many hosted models, and several local servers, speak the same protocol (`POST /chat/completions`), so one generic provider covers them instead of one adapter per vendor.

## What Changes

- A new provider `openai-compatible` in `packages/model`, selected with `MODEL_PROVIDER=openai-compatible`.
- Its settings: `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_MODEL`, `OPENAI_COMPAT_API_KEY` or `OPENAI_COMPAT_API_KEY_FILE`, `OPENAI_COMPAT_TIMEOUT`, `OPENAI_COMPAT_MIN_INTERVAL_MS`.
- Egress follows the existing rule: a host that is not local is `remote`, and a remote provider needs `MODEL_ALLOW_REMOTE=true`. The schema and the request go out; sample values go out only when the source has `includeSamples` on, as today.
- `deploy/compose.yaml` passes the new variables through; the key is read from the ignored `deploy/.env` or a secret file, never from the repository.
- `docs/model.md`, `docs/configuration.md`, `docs/security.md`, `docs/support.md`.

## Capabilities

### New Capabilities

- `model-provider`: the `openai-compatible` provider.

## Impact

- `packages/model/src` (provider, config, registry), `packages/backend/src/config.ts`, `deploy/compose.yaml`, docs, tests.
- No change to the dashboard description, the catalog or the prompts.

## Out of scope

- A vendor-specific adapter (Anthropic Messages API, Gemini native API). A vendor that is not OpenAI-compatible needs its own provider.
- Streaming (the provider reports `streaming: false`; the app does not need it).
- Choosing which hosted model is best: the existing `evals` cases are the way to compare, after this lands.
