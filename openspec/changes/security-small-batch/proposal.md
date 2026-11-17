## Why

The security audit of 2026-11-17 left six small findings that need no design debate, and two that are only noted. The owner decided each of the six on 2026-11-17 (relayed by the lead):

> L4: refuse superuser or writable roles at connect: call the existing `roleWritable` when a source is created and on Test connection; refuse with a plain error code and message ("This database user can change data. Use a read-only role.").
> L5: a run deadline (the overall deadline for a widget run request including extras, so a run cannot hold a connection beyond a hard maximum).
> L8: refuse a plain-http REMOTE Ollama endpoint when an API key is configured; localhost, 127.0.0.1 and ::1 over http stay allowed.
> L11: the model token budget cannot overshoot by more than one call and it fails closed.
> L15: no `GITHUB_TOKEN` persisted in the CI checkout.
> L17: assert `minimumReleaseAge` is configured, and add a Dependabot cooldown.

Findings, in the audit's words:

- **L4** "The read-only role safeguard is never checked": `roleWritable` exists and nothing calls it, so with a superuser source role the database layer of the five read-only layers is absent.
- **L5** "A stalled source server hangs a run forever": the timeout and the abort only ask the server to cancel; nothing on the client side gives up.
- **L8** "A remote Ollama host over plain http with an API key is accepted": the key and the prompt would travel in clear; the OpenAI-compatible provider already refuses the same setup.
- **L11** "The model-token budget can overshoot, and budgets fail open": the budget is checked before a call and recorded after it, and a store failure lets the call through.
- **L15** "CI puts `GITHUB_TOKEN` in the clone URL, so it stays in `.git/config` while pull-request code runs".
- **L17** "The release-age policy isn't written in config": `pnpm-workspace.yaml` has no `minimumReleaseAge`, the test only checks that no exclusion list exists, and Dependabot has no cooldown.

L6 (the repair prompt rebuild blocks the event loop) and L12 (no pagination on dashboard, version and token lists) are not fixed here: they are written into the backlog of `docs/release-checklist.md`.

## What Changes

- **L4** (rule revised the same day by the lead, see design.md): `POST /api/v1/sources` refuses a source whose role can change data: `422` `source_role_writable`, message "This database user can change data. Use a read-only role.". That means a superuser, `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on a table of the schema, or membership of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program` (new `roleCanChangeData` of `describeSession`). `CREATE` on the schema or the database is only a warning: the source connects and the `201` view carries `warnings: [{ code: "role_can_create", schema }]`, which the source row shows as a warning Notice. The Connect form shows the refusal sentence. The route for "Test connection" of `connect-postgres-structured` has not been built; that change adds the same check to it (see design.md, "Absorbing it into connect-postgres-structured").
- **L5**: the data layer gives up on a source that stops answering: a query waits `QUERY_TIMEOUT` plus 5 s for the server, then its socket is destroyed and the call rejects with `timeout`; an aborted query waits 2 s for the cancel and ends `cancelled`; the connect check, introspection, rollback and cancel request have their own limits; TCP keepalive is on. A widget run, extras included, has a hard maximum of `QUERY_TIMEOUT` plus 20 s and answers `504` `query_timeout` when it is reached.
- **L8**: `OLLAMA_HOST` over plain `http` to a host that is not local, together with `OLLAMA_API_KEY`, is a configuration error (and `createOllamaProvider` rejects it), as for the OpenAI-compatible provider. `isPlainHttpToRemote` moves next to `classify` and is exported as before.
- **L11**: a model call reserves tokens in the budget before it starts (8 000, or the whole budget when that is smaller), and replaces the reservation with the provider's reported usage when it ends (a failed call or a provider without usage gives it back). Concurrent calls therefore see each other; the budget can be passed by at most the excess of one call over its reservation. When the count cannot be read or written the call is refused `503` `budget_unavailable` before the model is called (fail closed). The source query budget is unchanged and stays fail open, now written down.
- **L15**: every checkout step of the workflow passes the token to git as an HTTP header of the `clone` and `fetch` commands only; the remote URL and `.git/config` carry no credential. A test fails on a token in a URL, on a git command that talks to the remote without the scoped header, and on a checkout action without `persist-credentials: false`.
- **L17**: `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` (one day); `.github/dependabot.yml` sets `cooldown.default-days: 7` for each ecosystem; `repo.test.ts` fails on a missing or lower value.
- Docs: `docs/security.md`, `docs/threat-model.md`, `docs/operations.md`, `docs/data-sources.md`, `docs/model.md`, `docs/ci-gates.md`, `docs/api.md`, `docs/release-checklist.md` (backlog L6, L12), `CHANGELOG.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sources-api`: ADDED "A source whose role can change data is refused, one that can create tables is warned about".
- `source-screens`: ADDED the refusal sentence of the Connect form and the warning Notice of the row.
- `postgres-adapter`: ADDED "The session says what the role can change and create" and "A source that stops answering is given up on".
- `dashboards-api`: ADDED "A widget run has a hard maximum".
- `ollama-client`: ADDED "A key is not sent over plain http to a remote host".
- `budgets`: MODIFIED "Model token budget" and "Storage" (reservation, fail closed).
- `dependency-policy`: ADDED "The release-age policy is written down".
- `ci-pipeline`: ADDED "The job token is not left in the clone"; MODIFIED "Dependabot" (cooldown).
- `threat-model`: ADDED the rows these controls change.
- `release-readiness`: ADDED the audit backlog.

## Impact

- `packages/data` (`postgres/connection.ts`, `postgres/adapter.ts`), `packages/model` (`ollama.ts`, `config.ts`, `openai-compat.ts`), `packages/backend` (`api/sources.ts`, `api/dashboards.ts`, `api/budgets.ts`, `limits/budget.ts`, `api/generate.ts`, `api/chat.ts`), `packages/frontend` (one sentence), `.github/`, `pnpm-workspace.yaml`, docs. No migration (the `usage` table takes the reservations as it takes counts).
- Behaviour that can break an existing setup: a source whose role can change data can no longer be connected until the role is made read-only (a role that can only create tables still connects, with a warning); existing sources are not checked again. A remote Ollama with a key over `http://` fails to start.

## Out of scope

- L6 (repair prompt cost) and L12 (pagination): backlog.
- Storing the `role_can_create` warning (it is returned once, see design.md).
- Re-checking the role of stored sources at start or at run time; a client-side deadline for every library call that is not listed.
- A budget for source queries that fails closed.
