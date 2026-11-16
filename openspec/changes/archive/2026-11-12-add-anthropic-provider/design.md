## Context

`ModelProvider` has `id`, `capabilities`, `egress`, `chat(request, options)`; a provider rejects only with `ModelError` (`docs/model.md`). `openai-compatible` is the model for config, key handling, spacing and timeouts. The flow sends `temperature`, `maxOutputTokens`, `format: "json"` and a system message; JSON comes from the prompt rules and the parse and repair path, not from a provider mode.

## Decisions

1. **Dependency: `@anthropic-ai/sdk`, pinned to an exact version** (no range). Reason: the SDK carries typed errors, retries disabled by us, the request typing for `output_config`, `cache_control` and content blocks, and follows API changes (parameters that are rejected on newer models). Writing the HTTP calls by hand would repeat that and drift. The SDK's `fetch` option is the test seam. `maxRetries: 0`: retry policy stays in the flow, as for the other providers. Its supply-chain risk is the usual one for a pinned, widely used package; the lockfile pins the tree.
2. **Request shape.** `client.messages.create({ model, max_tokens, system, messages, output_config: { effort } })`. The system message(s) of the request go to `system` as one text block with `cache_control: { type: "ephemeral" }`; user and assistant messages map to `messages`. Nothing else is sent:
   - no `temperature`, no `top_p` (rejected on Claude 4.7 and later): the flow's `temperature` option is ignored by this provider and `docs/model.md` says so;
   - no `thinking` parameter (Claude 5 models run adaptive thinking by default; `disabled` and `budget_tokens` are rejected on Haiku and Opus 5.5);
   - no assistant prefill (rejected). JSON comes from the existing prompt rules, the existing parser and the existing one repair call.
   `max_tokens` is `ANTHROPIC_MAX_TOKENS` (default 16000): it must cover thinking plus the answer, so the request's `maxOutputTokens` is not used as is. `seed` is not sent (not supported).
3. **Reading the answer.** Only `content` blocks of type `text` are read and joined; `thinking` blocks are skipped. `stop_reason` maps to `stop` (`end_turn`, `stop_sequence`), `length` (`max_tokens`) and `other`.
4. **Errors, mapped from the SDK's typed errors.** `AuthenticationError` and `PermissionDeniedError` become `provider_http_error` with the existing sentence "The model server refused the key."; `RateLimitError` (429) and 5xx become the retryable `provider_http_error` as today; our timeout becomes `provider_timeout` and an abort `provider_cancelled`; `NotFoundError` becomes `model_not_found`; a connection failure `provider_unreachable`; an answer with no text block `provider_bad_response`. `stop_reason: "refusal"` becomes `provider_bad_response` with the message "The model declined to answer this request." and is not retried by the flow's repair path (a repair call would ask the same thing). `stop_reason: "max_tokens"` becomes `provider_bad_response` with the hint "The answer was cut off; raise ANTHROPIC_MAX_TOKENS." Messages are one short line and never hold the key, a prompt, an answer or the response body.
5. **Key.** From `ANTHROPIC_API_KEY` or the file named by `ANTHROPIC_API_KEY_FILE`, not both, validated like the other keys; sent only as the SDK's credential to Anthropic's host; never logged, traced, put in an error or a response.
6. **Settings.** `ANTHROPIC_MODEL` is required and validated as a model name (1 to 200 characters, no whitespace or control characters). `ANTHROPIC_EFFORT` is `low`, `medium` or `high`, default `low`. `ANTHROPIC_MAX_TOKENS` is 1024 to 128000, default 16000. `ANTHROPIC_TIMEOUT` (default 120, 1 to 1800) and `ANTHROPIC_MIN_INTERVAL_MS` (default 0, 0 to 600000) follow the `OPENAI_COMPAT_*` rules, including the wait counting against the timeout. A key is required (there is no local mode). The other providers refuse every `ANTHROPIC_*` variable, as they refuse each other's.
7. **Egress.** `{ location: "remote", target: "api.anthropic.com" }`. `MODEL_ALLOW_REMOTE=true` is required. What goes out is the same as for any hosted provider: schema and request, and samples only when the source has `includeSamples` on.
8. **Caching and usage.** `usage.input_tokens`, `usage.output_tokens` map as today; `cache_read_input_tokens` and `cache_creation_input_tokens` are added to the provider's usage when present and shown in the eval report next to `tokens` (counts only). Cached tokens are billed less, so the cost table notes it.
9. **Eval.** `paneloom-eval run --provider anthropic` builds the provider from the `ANTHROPIC_*` variables like the other providers; `--repeat`, `--case`, `compare` are unchanged. A report never holds a key, a prompt or an answer.
10. **Cost (estimate, the owner applies the price).** Two full runs (before and after, 50+ cases times 5): `claude-haiku-5-5` about 1 to 3 USD, `claude-sonnet-5-5` about 15 to 30 USD, less with cache reads and more with long thinking. The measured `tokens` field replaces the estimate after the first run. The owner agrees to the cost before the first billed run.

## Risks / Trade-offs

- A new runtime dependency in the backend image. Mitigation: exact pin, lockfile, used only when `MODEL_PROVIDER=anthropic` is set (the module is imported lazily so the other providers carry no cost at start).
- Parameters the API rejects change with models. Mitigation: send the minimum (decision 2); a 400 from the API is a `provider_http_error` with the status only.
- Adaptive thinking spends output tokens that are billed. `ANTHROPIC_EFFORT=low` is the default; `max_tokens` bounds the worst case.
- The flow's `temperature` is ignored: a different model answers less deterministically. The measured eval is how this is judged.

## Open questions

- None blocking. Default effort `low` and default `max_tokens` 16000 are the owner's starting values and can be changed with the variables.
