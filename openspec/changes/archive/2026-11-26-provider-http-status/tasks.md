Implementation starts only after the owner approves this change. Rules for every part: no AI attribution in a commit or pull request; test values only, no real key, never read `.env` files; no billed model run (verification is scripted and free); prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; stop every service a test starts.

## 1. Implementation (implementer)

- [x] 1.1 `packages/model/src/types.ts`: `FailureError` gains `status?: number`.
- [x] 1.2 `packages/model/src/flow.ts`: in the three places that build `{ code, message }` from a `ModelError` (generate/chat attempt, selection call), add `status` from `err.details?.status` when the code is `provider_http_error` and the value is an integer. No other code gets the field.
- [x] 1.3 Check the three providers set `details: { status }` on every `provider_http_error` and nothing more (`openai-compat.ts`, `ollama.ts`, `anthropic.ts`); fix any path that does not.
- [x] 1.4 `packages/evals/src/runner.ts`: `error` gains `status`; the `errorCodes` key is `` `${code} ${status}` `` for `provider_http_error` with a status, else the code.
- [x] 1.5 `packages/evals/src/report.ts`: the type gains `status?`; `## Failures` and the table show the key (code and status). Report text without an errored `provider_http_error` stays byte for byte.
- [x] 1.6 `docs/model.md` (the error list and the eval report notes) and `CHANGELOG.md`.
- [x] 1.7 No change to the app UI or any prompt. The generate and chat routes must pass `error.status` through.

## 2. Black-box tests (tester, from the specs only)

- [x] 2.1 `model-provider`: against a local fake server, 401, 403, 429, 500 and 503 give `provider_http_error` with `details` `{ status }`; a body with a marker text and a test key never appear in `JSON.stringify(error)`. Anthropic path with a faked SDK error (429, 529). (Ticked at archive: tester #665.)
- [x] 2.2 `dashboard-generation`: scripted `provider_http_error` with status 429 gives `error.status` 429 in generate, chat, edit and the selection call; `provider_unreachable` and a parse failure give no `status` key; the failed error keys are exactly `code`, `message`, `status`. (Ticked at archive: tester #665.)
- [x] 2.2b `generation-api`: the three scenarios of "The API answer carries the HTTP status" on generate and chat. (Ticked at archive: tester #665.)
- [x] 2.3 `eval-harness`: the scenarios of "The report names the HTTP status of an errored run" (mixed 429 and 401 keys, the `## Failures` line, `report.json`, an older record, a missing status); a report with no errored `provider_http_error` equals the one before this change. (Ticked at archive: tester #665.)
- [x] 2.4 Process hygiene: after the runs, `ps` for orphan `cli.js serve` under the worktree; kill by PID. (Ticked at archive: tester #665.)

## 3. Verification (orchestrator, free)

- [x] 3.1 `npx @fission-ai/openspec validate provider-http-status --strict`; the scoped test tiers of the changed packages (`model`, `evals`); lint and typecheck.
- [x] 3.2 Optional free check: a scripted run with a fake server answering 429 shows `provider_http_error 429` in the printed table. No billed run. (Ticked at archive: optional, not run.)

## 4. Closing

- [x] 4.1 Archive the change after merge; remove the worktree and branch. (Ticked at archive: archived in the chore(openspec) archive pull request.)
