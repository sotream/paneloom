## Context

`provider-http-status` put the HTTP status on every `provider_http_error`. A Groq run of `openai/gpt-oss-20b` now shows `provider_http_error 400` on the cases with the longest answers. Groq answers a JSON-mode call that ran out of tokens with 400 and the body `{"error":{"message":"...","type":"invalid_request_error","code":"json_validate_failed","failed_generation":"..."}}`; reasoning tokens count toward `max_tokens`. We cannot confirm this from our own report, and we cannot raise the limit.

## Decisions

- **Code only, from one JSON path.** The provider keeps `error.code` of the body and nothing else. The `message` is free text and may echo the prompt; `failed_generation` is model output built from the schema and the request. Neither is kept, logged or traced.
- **Strict shape, no transform.** The value is kept only when it is a string matching `^[a-z0-9_.-]{1,64}$`. A value that does not match, or that contains the configured key, is dropped, not cut or lowercased, so nothing partial of a longer text can pass. A body that is not JSON, larger than the 64 KiB error cap, unreadable, or without a string `error.code` gives no code; the error stays `provider_http_error` with its status (a read failure never turns into `response_too_large`).
- **Which answers.** Every non-2xx except 401 and 403 (those bodies stay unread, as the key-handling requirement says). A 404 that names the model is still `model_not_found`; a 404 that does not gets the code like any other status.
- **Name `providerCode`.** In `ModelError.details`, `FailureError`, the API answer and the eval record. "Provider" makes plain that it is the server's vocabulary, not one of our `modelErrorCodes`.
- **Report key.** `errorCodes` stays one map: `provider_http_error 400 json_validate_failed` (code, status, provider code, single spaces) when the code is known, `provider_http_error 400` otherwise. A different code at the same status is a different row, which is the point.
- **The limit is a provider setting, like Anthropic's.** `OPENAI_COMPAT_MAX_TOKENS` (256 to 131072) replaces the request's `maxOutputTokens` on every call when set, the selection call included: a reasoning model spends its tokens before the 256-token selection answer too. Unset, nothing changes. The flow's `maxOutputTokens` option and its default stay as they are, so Ollama and the scripted tests are untouched. The upper bound is the largest completion limit among the services in `docs/model.md`; a provider that allows less answers 400, now with its code.
- **No `reasoning_effort`.** Not every OpenAI-compatible service accepts it; the limit is the general knob. Open question 2.
- **`json_validate_failed` stays a provider error** in this change (open question 1). Moving it to the repair turn needs a repair prompt without a previous answer and changes the outcome classes of `eval-report-honesty`; it waits for the owner and for the Groq check.

## Decided by the owner (2026-11-25)

The four open questions of the proposal are settled as recommended:

1. **`json_validate_failed` stays a provider error** for now: `provider_http_error`, no repair, an `error` run. A follow-up only if the Groq check (task 3.3) still shows it with the higher limit.
2. **No `reasoning_effort`.** The output limit is the only knob in this change.
3. **`providerCode` is in the generate and chat API answers**, beside `status`; the UI is unchanged.
4. **`OPENAI_COMPAT_MAX_TOKENS` is unset by default** (today's 3072, 256 for selection); the docs suggest 8192 for reasoning models on Groq.

## Spacing Groq calls (run-script practice, not spec)

`OPENAI_COMPAT_MIN_INTERVAL_MS` spaces the calls of one process. Three eval chains in three processes on one key do not see each other, so Groq answers 429. In the run scripts:

- run Groq chains one after another, not in parallel, on one key; or
- give each of `n` parallel chains `n` times the single-chain interval (three chains at 2000 ms each become 6000 ms each);
- with long prompts the token-per-minute limit binds before the request limit; read the model's limits page and size the interval from tokens per call, not calls;
- with `providerCode` in the report, a 429 shows as `provider_http_error 429 rate_limit_exceeded`, so a quota run is told apart from a token-limit 400 at a glance.

## Risks

- A provider could put something sensitive in `error.code`. The shape rule (64 characters, lowercase letters, digits, `_ . -`) leaves no room for a sentence or a mixed-case key, and a code that contains the configured key is dropped as well; tests with a key-shaped code check both.
- A higher limit uses more tokens per call against `MODEL_TOKEN_BUDGET`; that is the operator's choice and is in the docs.
