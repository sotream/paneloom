Implementation starts only after the owner approves this change. Rules for every part: no AI attribution in a commit or pull request; test values only, no real key, never read `.env` files; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; stop every service a test starts; bind fake servers to 127.0.0.1.

## 1. Implementation (implementer)

- [x] 1.1 `packages/model/src/openai-compat.ts`: `failForStatus` reads the body under `MAX_ERROR_BODY` for every non-2xx but 401 and 403 (a read failure or an over-cap body gives `""`, never `response_too_large`); after the existing 404 `model_not_found` check, parse the text as JSON and take `error.code` when it is a string matching `^[a-z0-9_.-]{1,64}$` and not containing the configured key; throw `provider_http_error` with `details` `{ status }` or `{ status, providerCode }`. Nothing else of the body is kept.
- [x] 1.2 Same file: the config gains `maxTokens?: number` (integer 256 to 131072, added to the allowed keys); when set, `requestBody` sends it as `max_tokens` on every call, otherwise the request's `maxOutputTokens` as today.
- [x] 1.3 `packages/model/src/config.ts`: `OPENAI_COMPAT_MAX_TOKENS` joins the `COMPAT` list (refused with another provider), is read with `digits(…, 256, 131072)` and no default, and is passed as `maxTokens` only when set. The `PANELOOM_` prefixed form follows from the existing mapping; check it.
- [x] 1.4 `packages/model/src/types.ts`: `FailureError` gains `providerCode?: string`. `flow.ts` `failure`: add `providerCode` from `err.details.providerCode` when the code is `provider_http_error` and the value matches the shape. No other code gets it.
- [x] 1.5 Generate and chat routes: confirm `error.providerCode` passes through as `error.status` does; no UI change.
- [x] 1.6 `packages/evals/src/runner.ts`: the `error` record gains `providerCode`; the `errorCodes` key is `` `${code} ${status} ${providerCode}` `` when both are known, `` `${code} ${status}` `` with a status only, else the code. `report.ts`: the type gains `providerCode?`; the table and `## Failures` show the key. A report without a provider code stays byte for byte.
- [x] 1.7 Docs: `docs/model.md` (the `OPENAI_COMPAT_*` table gains `OPENAI_COMPAT_MAX_TOKENS` with a note that reasoning models such as Groq `openai/gpt-oss-20b` spend part of the limit on reasoning, suggest 8192; the error notes name `providerCode`), `docs/configuration.md` (the `PANELOOM_OPENAI_COMPAT_*` row), `CHANGELOG.md`.
- [x] 1.8 Unit tests beside the code for 1.1 to 1.6 (implementer's own, from the scenarios).

## 2. Black-box tests (tester, from the specs only)

- [x] 2.1 `model-provider`, against a local fake OpenAI-compatible server on 127.0.0.1: 400 with the `json_validate_failed` body of the scenario gives `details` `{ status: 400, providerCode: "json_validate_failed" }` and `JSON.stringify(error)` holds no `secret-body`, `secret-gen` or test key; 429 with `rate_limit_exceeded`; the bad shapes (`Bad Request`, 65 characters, `a/b`, a number, a lowercase code containing the test key); an HTML 500, an over-cap 400 body, `{"error":"bad"}`; 401 with a code stays `{ status: 401 }`; 404 with `unknown_url` and a 404 naming the model. (Ticked at archive: tester #688, 47/47 on #689.)
- [x] 2.2 `model-provider`: the fake server records request bodies; without `OPENAI_COMPAT_MAX_TOKENS` they carry `max_tokens` 3072 and 256; with `8192` both carry 8192. The configuration scenarios: `255`, `131073`, `8k`, empty, and the variable with `MODEL_PROVIDER=ollama`, each naming the variable and never the value. (Ticked at archive: tester #688, 47/47 on #689.)
- [x] 2.3 `dashboard-generation`: scripted `provider_http_error` with `providerCode` gives `error.providerCode`, one provider call, no repair; the exact key sets with and without a provider code; other codes carry neither field. (Ticked at archive: tester #688, 47/47 on #689.)
- [x] 2.4 `generation-api`: the four scenarios of "The API answer carries the HTTP status" on generate and chat, with the fake server. (Ticked at archive: tester #688, 47/47 on #689.)
- [x] 2.5 `eval-harness`: the scenarios of "The report names the HTTP status of an errored run", including the provider-code rows, the `## Failures` line, `report.json`, an older record, and a report without errored runs equal to the one before this change. (Ticked at archive: tester #688, 47/47 on #689.)
- [x] 2.6 Process hygiene: after the runs, `ps` for orphan `cli.js serve` and fake servers under the worktree; kill by PID. (Ticked at archive: tester #688, 47/47 on #689.)

## 3. Verification (orchestrator)

- [x] 3.1 `npx @fission-ai/openspec validate provider-output-limit --strict`.
- [x] 3.2 Scoped test tiers of `model` and `evals`, the API tests of the generate and chat routes; lint and typecheck. (Ticked at archive: pnpm check green on #689 and on main.)
- [x] 3.3 Free Groq check on `openai/gpt-oss-20b` (free tier, no billed provider): run `crm-top-5-deals` and `infra-three-kpis` (one chain, `OPENAI_COMPAT_MIN_INTERVAL_MS` sized for the token-per-minute limit, no parallel chain on the key). First without `OPENAI_COMPAT_MAX_TOKENS`: the report must show `provider_http_error 400 json_validate_failed`, which confirms or refutes the hypothesis. Then with `OPENAI_COMPAT_MAX_TOKENS=8192`: record the outcomes and the output-token counts. Write both results in the PR; a remaining 400 with this code goes to open question 1. (Dropped by the owner, 2026-11-26: Groq free-tier limits make the check unusable.)

## 4. Closing

- [x] 4.1 Archive after `provider-http-status` (four MODIFIED requirements here copy requirements that change adds); remove the worktree and branch. (Ticked at archive.)
