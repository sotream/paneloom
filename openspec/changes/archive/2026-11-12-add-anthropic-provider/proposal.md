## Why

The owner wants the eval gate for `prompt-assumptions-and-polarity` measured on Claude. The `openai-compatible` provider cannot call Claude through Anthropic's OpenAI-compatible endpoint:

- it answers 400 to `response_format: {"type":"json_object"}` (only `json_schema` with `strict: true` is accepted) and to `temperature` below 1 on Claude 5 models (the flow sends 0.1);
- thinking is on and cannot be configured there, so `max_tokens: 3072` truncates answers;
- there is no prompt caching, though the system prompt (catalog and rules) repeats on every call.

A native provider on the Messages API avoids all four.

## What Changes

- A provider `anthropic` in `packages/model`, selected with `MODEL_PROVIDER=anthropic`, built on `@anthropic-ai/sdk` (`client.messages.create`).
- Settings: `ANTHROPIC_MODEL`, `ANTHROPIC_API_KEY` or `ANTHROPIC_API_KEY_FILE`, `ANTHROPIC_EFFORT`, `ANTHROPIC_MAX_TOKENS`, `ANTHROPIC_TIMEOUT`, `ANTHROPIC_MIN_INTERVAL_MS`. Other providers refuse them.
- Egress is always `remote` (`api.anthropic.com`): `MODEL_ALLOW_REMOTE=true` is required, and the provider shows in `describeEgress` and in the Settings "where your data goes" view.
- The system prompt is sent with `cache_control: { type: "ephemeral" }`; cache reads are reported in the usage.
- `paneloom-eval run --provider anthropic`; `docs/model.md` measurement procedure and cost table; `docs/configuration.md`, `docs/security.md`; `deploy/compose.yaml` passes the variables through.

## Capabilities

### New Capabilities

- `anthropic-provider`: the provider, its settings, request shape, error mapping and egress.

## Impact

- `packages/model` (provider, config, registry, egress), `packages/backend/src/config.ts`, `packages/evals` (`--provider anthropic`), `deploy/compose.yaml`, docs, tests, and one new runtime dependency `@anthropic-ai/sdk`.
- No change to the dashboard description, the catalog or the prompts. No live API call in any test.

## Out of scope

- A configurable base URL (the host is fixed to Anthropic's API; a gateway needs its own change).
- Streaming (`streaming: false`, as the other hosted provider).
- Tool use, structured outputs, extended-thinking configuration, vision.
- Running the measurement of #80 (a later step that needs the owner's key and consent to the cost).
