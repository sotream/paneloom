## Why

A `Filter` widget lists the values of one column, and its query has dimensions and no measure. The compiler adds `GROUP BY` only when there is a measure, so the query is `SELECT stage FROM leads LIMIT 50`: `limit` counts rows, not values. On the crm seed (200 leads, ids 1 to 60 are "new") a Stage filter at limit 50 offers only "new". Any real column that repeats within the first `limit` rows loses values and nothing says so.

## What Changes

- The query compiler takes an option `distinct`. With it, a query that has dimensions and no measure compiles to `SELECT DISTINCT ...`, so `limit` counts distinct values.
- The run and copy endpoints and the evals runner pass `distinct: true` for a `Filter` widget, and only for it.
- No change to `QuerySpec`, the catalog, the schema, the model, the prompt or the goldens; no paid run.

## Capabilities

### Modified Capabilities

- `query-compiler`: the `distinct` option.
- `widget-run`: a Filter's run is compiled with it.

## Impact

`packages/data` (`compile.ts`, the adapter's `compile` signature, conformance and tests), `packages/backend` (`dashboards.ts`), `packages/evals` (`runner.ts`), `CHANGELOG.md`, `docs`. Stored dashboards need no migration: the stored query is the same.

## Out of scope

- A note when a Filter has more distinct values than its `limit` (see design.md, open question).
- `DISTINCT` for any other widget.
