## Why

`filter-not-applied-note` says a `type_mismatch` entry carries `columnType` of `text`, `number`, `boolean` or `date`. The source's schema can hold a column with no logical type (`other`), and a filter on it is skipped with `type_mismatch` too. The type name has to cover it.

## What Changes

- `skipped[].columnType` can also be `other`; the header tooltip then reads "<label> does not fit this column".

## Capabilities

### Modified Capabilities

- `dashboard-filters` (see `filter-not-applied-note`): the value set of `columnType`.

## Impact

- `packages/backend/src/api/dashboard-filters.ts` (already sends it), `docs/api.md`, the frontend's wording; no prompt change.
