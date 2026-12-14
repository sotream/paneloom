Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Offline tests use a throwaway local PostgreSQL bound to 127.0.0.1.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Backend

- [ ] 1.1 `access.ts` `readSchema`: map by code (connection codes to `onUnreachable` as now; `timeout` to `504 query_timeout`; `cancelled` rethrown; the rest `502 source_error` with the fixed message); one `warn` with code and source id. When the caller passes `onUnreachable` (registration, test) every `DataError` goes to it as before.
- [ ] 1.2 `execute-widget.ts`: audit `timeout` for an `ApiError` `query_timeout` and `rejected` (no reason) for `source_error`; the answers pass through.
- [ ] 1.3 `jobs/run-widget.ts` `classOf`: `source_error` is `internal` (assert it is not in the transient set).
- [ ] 1.4 Unit and integration tests of the scenarios of `sources-api` (“Schema read timeout”, “Schema read permission denied”, “Schema read execution failure”, “Schema read failures”) and `dashboards-api`; `docs` of the API lists `source_error`.

## 2. Frontend

- [ ] 2.1 `messages.ts` `sourceErrors`: `source_error` and `query_timeout`; `canvas/error-codes.ts`: `E_SOURCE_ERROR`; `chat/model.ts`: no Retry for `source_error`.
- [ ] 2.2 Stories and tests of the scenarios of `frontend-components` and `chat-panel`.

## 3. Checks and tester

- [ ] 3.1 `pnpm -r typecheck`, `pnpm lint`, unit and integration tests, `pnpm storybook` build.
- [ ] 3.2 Black-box tester (spec-only, writes tests from the scenarios of this change): suite against a PostgreSQL role that cannot read a catalog table, a statement timeout on the catalog query, a stopped database; the schema, generate and run routes; registration still `422`.
- [ ] 3.3 Remove the worktree and branch after the merge.
