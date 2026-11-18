## Why

Roadmap item 1, owner-approved 2026-11-17: "Query cost guard: `EXPLAIN (FORMAT JSON)` without `ANALYZE` before a run. Refuse with a clear reason when the estimated rows or cost is over a configurable threshold. Useful on its own and a prerequisite for joins."

Today the only protection of the person's database from a heavy widget query is after the fact: `QUERY_TIMEOUT` cancels it once it has run for 15 seconds, the run deadline (audit L5) drops a source that stops answering, and the caps and the budget limit how many runs happen. A query that would scan a very large table still takes a session, I/O and CPU for the whole timeout on every load of the dashboard, for every viewer. A hand-written or model-written widget (a DataTable with `limit` 10000 over a huge unindexed table, a `count_distinct` over the whole history) is valid, so nothing refuses it. The planner knows an estimate before anything is read; asking for it costs one statement.

## What Changes

- **Estimate.** A new optional adapter function `estimate(connection, compiled, options) -> { totalCost, planRows, heldRows, nodes? }`. The Postgres adapter runs `EXPLAIN (FORMAT JSON)` (never `ANALYZE`) of the same compiled SQL with the same parameters, in a read-only transaction, so the query itself is never executed.
- **Guard.** `execute` takes an optional `limits.guard` `{ maxCost, maxRows, explainTimeoutMs }`. With it, the estimate runs in the same session and transaction just before the query; over a limit, `execute` rejects with the new `DataError` code `too_expensive` and the query is not sent. Without it nothing changes (evals, conformance, tests).
- **Backend.** The widget run route (a Filter's value list is a widget run too) passes the guard from the configuration and answers a refusal `422 query_too_expensive` with a plain sentence and the numbers; the audit entry has status `refused`; the extra single-row aggregates of a run are guarded too and are skipped when refused.
- **Variables.** `QUERY_MAX_COST` (default `1000000`), `QUERY_MAX_ESTIMATED_ROWS` (default `5000000`), `EXPLAIN_TIMEOUT` (default `3` seconds); `0` turns a limit off, and both limits off means no `EXPLAIN` at all.
- **Frontend.** The widget error table gets `E_QUERY_TOO_EXPENSIVE` with a sentence built from the numbers; the existing error state and Retry are kept.
- **Metrics and audit.** `refused` joins the run statuses; a new counter `paneloom_query_guard_total{result}`.
- **Docs (with the implementation, not in this change):** `docs/security.md`, `docs/operations.md`, `docs/configuration.md`, `docs/api.md`, `docs/data-sources.md`, `docs/threat-model.md`, `docs/ui.md`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-package`: `estimate?` on the adapter, the `Estimate` type, `Limits.guard`, the error codes `too_expensive` and `estimate_unavailable`.
- `postgres-adapter`: the Postgres estimate and the guard inside `execute`.
- `adapter-conformance`: an adapter that has `estimate` is checked for its shape.
- `dashboards-api`: the run route refuses an expensive query, guards the extras.
- `audit-log`: the status `refused` and what its entry holds.
- `metrics`: `paneloom_query_guard_total`, the status `refused`.
- `runtime-configuration`: three variables.
- `frontend-components`: `E_QUERY_TOO_EXPENSIVE`.

## Impact

- `packages/data` (types, errors, Postgres connection), `packages/backend` (config, run route, metrics, audit), `packages/frontend` (error table, sentence), tests, docs. No migration (the audit `status` column is free text; the numbers go in `text`), no new endpoint, no new dependency.
- Behaviour that changes with the defaults: a widget whose plan costs more than 1 000 000 or holds more than 5 000 000 rows in a sort, hash or window is refused instead of running to the timeout. Small sources, the eval seeds and CSV sources (at most 1 000 000 rows) are far below both numbers.
- One extra statement per guarded query, in the same session (see the design).

## Out of scope

- A Settings screen for the limits (the variables are the interface; a screen can follow).
- The join index check: the interface returns the plan nodes, the joins change decides what to do with them.
- A MySQL adapter (the interface is dialect-neutral; the mapping to `EXPLAIN FORMAT=JSON` is noted).
- Export: it does not exist yet; when it does it runs through the same `execute` and decides its own limits.
- `EXPLAIN ANALYZE`, plan caching, a plan viewer in the app, per-source or per-role limits.
