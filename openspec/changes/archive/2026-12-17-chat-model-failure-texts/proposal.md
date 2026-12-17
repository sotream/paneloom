## Why

With an expired Claude key the chat says "The model could not give a valid answer. Nothing was changed. Try again, or say it another way." and offers Retry (issue #1109, https://github.com/sotream/paneloom/issues/1109, by the designer). The backend knows the key was refused (`provider_http_error`, status 401), but `modelFailure` in the frontend's `messages.ts` has no text for it, so the panel falls back to `CHAT_FAILED`. The same happens for `model_not_found`, `invalid_config`, `provider_bad_response` and the provider's 429 and 5xx. "Say it another way" blames the request when the setup or the provider is the cause.

## What Changes

- One text per cause, each ending "Nothing was changed.": refused key (401, 403), provider limit (429), provider outage (5xx, 529 included), `model_not_found`, `invalid_config`, any other provider status (with "(HTTP <status>)"). Texts are copied from the issue.
- Retry only for 429, 5xx and (open question) `provider_bad_response`; none for the admin causes.
- `CHAT_FAILED` stays for an answer that came back and was not valid, and for a code with no text of its own.
- The panel reads `error.status` of the failed chat answer. The API already sends it (`generation-api` "The API answer carries the HTTP status"), so no new field; the frontend's `ChatResponse` type gains `status?` and `providerCode?`.
- Not in this change: any prompt text, any backend code, the env variable names in the chat, the generate (start) screen texts.

## Impact

- Specs: `chat-panel` (two requirements added, "Retry only where trying again can help" modified), `generation-api` ("The API answer carries the HTTP status" modified: the UI now uses it).
- Code: `packages/frontend/src/messages.ts`, `chat/model.ts` (`modelFailureOf`), `chat/panel.tsx`, `types.ts`; tests in `packages/frontend/test/`. No backend or model-package change.
- Tests that pin the old contract change on purpose: none expected; the existing `provider_timeout` and `answer_cut_off` tests stay.
