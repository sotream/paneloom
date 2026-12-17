Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Offline tests use a throwaway local PostgreSQL (`postgres:16` container) bound to 127.0.0.1.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; run `pnpm -r typecheck` before the pull request.
- Implementers do not edit `tester-*` files.
- Do not change any prompt text (`packages/model/src/prompts*`); no backend change is needed.

## 1. Frontend

- [ ] 1.1 `packages/frontend/src/types.ts`: in `ChatResponse`, the `failed` variant's `error` becomes `{ code: string; message?: string; status?: number; providerCode?: string; issues?: unknown[] }`.
- [ ] 1.2 `packages/frontend/src/messages.ts`: add these exports, texts exactly (straight apostrophes), next to `modelFailure`:
  - `MODEL_KEY_REFUSED = "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed."`
  - `MODEL_RATE_LIMITED = "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed."`
  - `MODEL_PROVIDER_DOWN = "The model provider is having trouble. Try again in a few minutes. Nothing was changed."`
  - `MODEL_NOT_FOUND = "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed."`
  - `MODEL_BAD_CONFIG = "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed."`
  - `modelRefused = (status: number) => \`The model provider refused the request (HTTP ${status}). An admin can check the provider account and key. Nothing was changed.\``
  - Add `model_not_found: MODEL_NOT_FOUND`, `invalid_config: MODEL_BAD_CONFIG`, `provider_bad_response: MODEL_PROVIDER_DOWN` to `modelFailure`. `CHAT_FAILED` is unchanged.
- [ ] 1.3 `packages/frontend/src/chat/model.ts`: `modelFailureOf(code, status?)`. For `code === "provider_http_error"` and an integer `status`: 401 or 403 gives `{ message: MODEL_KEY_REFUSED, retry: false }`; 429 gives `{ MODEL_RATE_LIMITED, retry: true }`; 500 to 599 gives `{ MODEL_PROVIDER_DOWN, retry: true }`; any other integer gives `{ modelRefused(status), retry: false }`; a missing status falls to `CHAT_FAILED` with Retry. `model_not_found` and `invalid_config`: `retry: false`. `provider_bad_response`: `retry: true`. Everything else as today (`answer_cut_off` no Retry, `remote_not_allowed` link, unknown code `CHAT_FAILED` with Retry). Update the doc comment.
- [ ] 1.4 `packages/frontend/src/chat/panel.tsx` (line with `modelFailureOf(r.error.code)`): pass `r.error.status`.

## 2. Tests

- [ ] 2.1 `packages/frontend/test/chat-model.test.ts`: a table over `modelFailureOf`: (`provider_http_error`, 401), 403, 429, 500, 503, 529, 400, 402, 404 (each exact text and `retry`), 302 (refused text, no Retry), no status (`CHAT_FAILED`, Retry), `model_not_found`, `invalid_config` (no Retry), `provider_bad_response` (5xx text, Retry), `provider_timeout` and `answer_cut_off` unchanged, unknown code `CHAT_FAILED`.
- [ ] 2.2 `packages/frontend/test/chat.test.tsx` (next to the `provider_timeout` and `answer_cut_off` tests): one case per cause with the mocked answer `{ status: "failed", error: { code, status }, trace }`: the exact text shows with the red icon, Retry is present for 429, 5xx and `provider_bad_response` and absent for the others, the request is back in the field, and the text does not hold "say it another way" except for an invalid answer.
- [ ] 2.3 Do not add a backend test: the status is already pinned by `packages/backend/test/tester-provider-http-status.integration.test.ts`.

## 3. Checks

- [ ] 3.1 `pnpm -r typecheck`; lint; `pnpm --filter @paneloom/frontend exec vitest run`. The backend is untouched, so its integration suite is not required; if you run it, use your own `postgres:16` container on 127.0.0.1 and remove it after.
- [ ] 3.2 Run the tester browser suites for the chat panel with `A11Y_BROWSER` (they skip silently otherwise).
