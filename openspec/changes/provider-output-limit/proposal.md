## Why

Groq `openai/gpt-oss-20b` answers HTTP 400 on the cases with the longest answers (`crm-top-5-deals`, `infra-three-kpis`, and repair calls). The eval report shows `provider_http_error 400` and nothing more. The likely cause: the flow sends `max_tokens` 3072 (the fixed default of `maxOutputTokens` in `packages/model/src/flow.ts`), the model's reasoning tokens count toward that limit, and with `response_format` `json_object` Groq answers 400 `json_validate_failed` ("max completion tokens reached before generating a valid document") instead of 200 with `finish_reason` `length`. That is a hypothesis: `failForStatus` in `openai-compat.ts` drops the body of every error answer but a 404, so the provider's own error code is never recorded. And the limit cannot be raised for the OpenAI-compatible provider.

## What the code does today (read from `main` at 3cb15930)

- `openai-compat.ts`: `max_tokens` is the request's `maxOutputTokens`: 3072 from the flow for generate, chat, edit and repair, 256 for the selection call. No variable changes it. `failForStatus` reads the body only for 404 (to find `model_not_found`) and cancels it otherwise. `details` is `{ status }` (`provider-http-status`, merged, not archived).
- The Anthropic provider already takes its limit from `ANTHROPIC_MAX_TOKENS` (default 16000) and ignores the request's value.
- The flow copies `code`, `message` and `status` into the failed result; the eval runner keys `errorCodes` by `code status`.

## What Changes

- **The provider's error code is recorded** (`model-provider`, MODIFIED "An HTTP error carries its status"): for a non-2xx answer other than 401 and 403, the OpenAI-compatible provider reads the body under the existing 64 KiB error cap, parses it as JSON and, when `error.code` is a string of 1 to 64 characters from `[a-z0-9_.-]`, sets `details.providerCode` to it. Anything else gives no `providerCode`. Never the message, `failed_generation`, a header, the URL or the key.
- **It reaches the failed result, the API answer and the eval report** (`dashboard-generation`, `generation-api`, `eval-harness`, MODIFIED): `error.providerCode` beside `error.status`; the `errorCodes` key becomes `provider_http_error 400 json_validate_failed` when the code is known, and stays `provider_http_error 400` otherwise.
- **The output limit is configurable** (`model-provider`, ADDED "The output limit of the OpenAI-compatible provider", which extends "OpenAI-compatible provider" and "Limits and errors"): `OPENAI_COMPAT_MAX_TOKENS`, an integer from 256 to 131072, unset by default. Unset, the provider sends the request's `maxOutputTokens` as today (3072, 256 for selection). Set, it is the `max_tokens` of every call of that provider, as `ANTHROPIC_MAX_TOKENS` is for Anthropic.

## Not in scope

- `reasoning_effort`. Groq documents it for the gpt-oss models, but other OpenAI-compatible services reject or ignore it; the limit alone should be tried first (open question 2).
- Treating `json_validate_failed` as a model miss that goes to the repair turn (open question 1). Today it stays a `provider_http_error` and an `error` run.
- The Ollama and Anthropic error bodies. Ollama's error is a plain string and the Anthropic SDK has its own error types; neither is part of this failure.
- A retry or back-off on 429, and `Retry-After` (unchanged from `provider-http-status`).

## Open questions for the owner

1. **`json_validate_failed` as a model miss.** It means the model ran out of tokens before valid JSON, which is a model failure, not a provider failure. Moving it to the repair turn changes the `error`/`failed` split that `eval-report-honesty` set up, and the repair prompt has no previous output (Groq's `failed_generation` must not be kept). Recommendation: not now; record the code and raise the limit first, and open a follow-up only if the Groq check still shows it.
2. **`reasoning_effort`.** Recommendation: leave it out; if the limit is not enough, add an optional `OPENAI_COMPAT_REASONING_EFFORT` (`low`, `medium`, `high`, unset by default, sent only when set) in a later change.
3. **`providerCode` in the API answer.** Recommendation: yes, as `status` is: a sanitized short code, additive, the UI unchanged. It tells a self-hoster "json_validate_failed" or "rate_limit_exceeded" without a log dive.
4. **Default of `OPENAI_COMPAT_MAX_TOKENS`.** Recommendation: unset (today's 3072); the docs suggest 8192 for reasoning models on Groq. A higher default would change every other OpenAI-compatible service's token use.

## Impact

- Code: `packages/model/src/openai-compat.ts`, `config.ts`, `types.ts` (`FailureError`), `flow.ts` (the `failure` helper), `packages/evals/src/runner.ts`, `report.ts`. Docs: `docs/model.md`, `docs/configuration.md`, `CHANGELOG.md`.
- No prompt change, no case change. Old reports stay readable: the new fields are optional.
- Archive after `provider-http-status`: four MODIFIED requirements here copy requirements that change ADDS.
