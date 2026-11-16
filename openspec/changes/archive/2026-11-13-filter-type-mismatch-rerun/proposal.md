## Why

`server-side-dashboard-filters` (decision 17 and the `canvas` requirement) says a widget that a former run reported as skipped for a filter with `column_not_in_table`, `column_hidden` or `type_mismatch` is not re-run for that filter. The first two depend only on the schema and the stored widget. `type_mismatch` depends on the value: a select on a number column skips "abc" but applies "20". A widget left unrun after a value change would keep unfiltered data under a filter that now applies.

## What Changes

- Only `column_not_in_table` and `column_hidden` are sticky. A widget skipped with `type_mismatch` is run again whenever the filter's value changes, so the reason is re-checked on every value.

## Capabilities

### Modified Capabilities

- `canvas` (see `server-side-dashboard-filters`): which widgets a filter change re-runs.

## Impact

- `packages/frontend/src/canvas/dashboard-filters.ts` (`structuralSkips`) already does this; spec text only, plus the test that pins it.

## Out of scope

- Anything else in `server-side-dashboard-filters`.
