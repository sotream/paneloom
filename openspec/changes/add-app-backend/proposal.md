## Why

Task group 6 of `docs/spec.md` (section 9) is the app. Its screens need the designer's components (group 5), but everything behind them does not: authentication, connecting a source or uploading a CSV, storing dashboards with versions, running generation and point edits, executing a widget's query read-only and showing the SQL, settings that say where data goes, and an audit log. This change is the backend half of group 6, called 6a. The frontend (6b: connect source, data overview, chat plus canvas, query view, settings screens) gets its own change after group 5, against the HTTP API specified here.

Everything is checkable from the outside through the `paneloom` binary, its HTTP API, a fake Ollama server and a PostgreSQL container, so the hidden suite needs no model and no internet.

## What Changes

- `@paneloom/backend` gains an authenticated HTTP API under `/api/v1`: session check, sources (PostgreSQL and CSV upload), schema, settings, dashboards with versions and revert, generate, point edit, per-widget run, audit log, and a served OpenAPI document.
- Internal-store migration `0002`: sources, dashboards, dashboard versions, settings, audit entries.
- Source credentials are encrypted at rest (AES-256-GCM) with a key from the environment.
- New environment variables: `AUTH_TOKEN`, `SECRET_KEY`, `SANDBOX_WRITER_URL`, `SANDBOX_READER_URL`, `QUERY_TIMEOUT`, `QUERY_MAX_ROWS`; the model variables of group 4 are validated by `serve`. `docs/configuration.md` and a new `docs/api.md` document them.
- `@paneloom/backend` gains workspace edges to `@paneloom/catalog`, `@paneloom/data`, `@paneloom/model`.

## Capabilities

### New Capabilities

- `app-config`: the new variables, fail-fast validation, the new workspace edges.
- `auth`: the single-user bearer token.
- `secrets`: encryption of stored connection details.
- `sources-api`: sources, CSV upload, schema, settings.
- `dashboards-api`: dashboards, versions, revert, validated save, per-widget run.
- `generation-api`: generate and point edit.
- `audit-log`: what is recorded and how it is read.
- `api-contract`: error format, body limits, OpenAPI, headers.

### Modified Capabilities

None of the group 1 to 4 specs is edited. `app-config` states which group 1 scenarios it amends (the declared workspace edges, the variable list of `docs/configuration.md`, `serve` needing the new variables).

## Impact

- `packages/backend`: new routes, services, migration; new runtime dependencies are only the workspace packages (no new third-party package: Fastify, `pg` and Node's `crypto` cover it).
- `packages/backend/test`: unit tests, and integration tests that use their own container, as in group 3.
- Dockerfile: the `deps` stage already copies every `package.json`; no change expected. CI: the `integration` job already runs backend integration tests.

## Out of scope

- The frontend and anything visual (6b, needs group 5). Serving static files.
- OIDC, API tokens, roles (a later change; the single token is the zero-config default of spec section 11).
- Rate limits, per-source query budgets and model token budgets (group 7).
- Streaming responses (server-sent events). Progressive loading is done by the client calling the per-widget run endpoint widget by widget.
- Raw SQL mode, additional adapters, remote model providers beyond what `MODEL_ALLOW_REMOTE` already allows.
- Metrics and tracing hooks (group 7).
