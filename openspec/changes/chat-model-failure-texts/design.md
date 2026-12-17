## Context

Source: the designer's issue #1109, "Chat: model setup and provider failures show "say it another way"" (https://github.com/sotream/paneloom/issues/1109).

Flow, end to end:

1. The providers (`packages/model/src/{ollama,openai-compat,anthropic}.ts`) reject with `ModelError`: a non-2xx answer is `provider_http_error` with `details.status` (401, 403, 429, 5xx, any other); a 404 naming the model is `model_not_found`; a missing or wrong setting is `invalid_config`; an answer that is not JSON, has no text, a `refusal` or `max_tokens` stop is `provider_bad_response` (`model-provider`, `model-package`).
2. `packages/model/src/flow.ts` ends the attempt as `failed` with `error: { code, message }` and, for `provider_http_error` only, `status` and `providerCode` (`failure()`; `dashboard-generation`). A `provider_http_error` is never repaired. An answer that came back but is not valid ends with the validator's code (or `answer_cut_off`).
3. `packages/backend/src/api/chat.ts` stores nothing and returns that result as `200 { status: "failed", error, trace }` (`generation-api` "The API answer carries the HTTP status": `error.status`, `error.providerCode`). So the status reaches the client already; no API field is added.
4. `packages/frontend/src/chat/panel.tsx` calls `modelFailureOf(r.error.code)`; `chat/model.ts` looks the code up in `modelFailure` (`messages.ts`: `provider_unreachable`, `provider_timeout`, `remote_not_allowed`, `answer_cut_off`) and falls back to `CHAT_FAILED`; Retry is on unless `answer_cut_off`. The `ChatResponse` type of `types.ts` has no `status`. That is the gap: the status is sent and dropped.

`provider_bad_response` is the one cause the designer lists without a text. It is raised when the provider's answer is empty, not JSON, a refusal or a token stop, so it is the provider's side, not the person's wording. The closest text is the outage one ("having trouble", Retry). Open question for the owner and the designer.

## Decisions

Copied from the issue.

**Decision**

One text per cause, all ending in "Nothing was changed." Retry only where waiting can help.
- 401/403: "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed." No Retry.
- 429 from the provider: "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed." Retry.
- 5xx from the provider (incl. 529 overloaded): "The model provider is having trouble. Try again in a few minutes. Nothing was changed." Retry.
- `model_not_found`: "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed." No Retry.
- `invalid_config`: "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed." No Retry.
- Any other 4xx from the provider (e.g. billing or credits): "The model provider refused the request (HTTP <status>). An admin can check the provider account and key. Nothing was changed." No Retry.
- `CHAT_FAILED` ("say it another way") stays only for an answer that came back and was not valid.

**Why**

- "Say it another way" tells the person their request is the problem. Here it isn't: they rephrase, retry and fail the same way.
- An editor can't fix a key or a model name, so the text says who can.
- Retry only where the cause can pass on its own (limits, provider outage).

**Rejected**

- One generic "Something went wrong with the model": it doesn't tell the person whether to wait, rephrase or ask an admin.
- Naming the env variable in the chat: it depends on the provider, and editors and viewers see this text too. The docs (`docs/model.md`) are where an admin looks.

## Choices where the issue is silent

- `provider_bad_response` takes the 5xx text and Retry (open question).
- A `provider_http_error` with a status outside 4xx and 5xx (a refused redirect, 3xx) takes the "other" text with its number; one with no `error.status` (not possible today, the server always sends it) keeps `CHAT_FAILED`.
- The other model codes (`response_too_large`, `prompt_too_large`, `invalid_input`, `cancelled`) are not in the issue and keep `CHAT_FAILED`; `provider_unreachable`, `provider_timeout`, `remote_not_allowed`, `answer_cut_off` keep their texts.
- The text is chosen in the frontend from `error.code` and `error.status`; `error.message` of the answer is not shown (it is English for logs, and for 401 would be the model-server sentence).
- The prompt text sent to the model does not change; no eval run is needed.
