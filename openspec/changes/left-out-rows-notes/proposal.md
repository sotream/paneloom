## Why

A widget can drop 54 return rows and say nothing: the negative-row note counts after the filter, so it vanishes exactly when rows were left out, and a cleaning filter also hides the missing-values note (https://github.com/sotream/paneloom/issues/1259, rules 2, 5, 6 and 7).

## What Changes

- A note "54 rows with a negative amount left out".
- Missing and repeat notes count before cleaning filters.
- Notes say "rows" with the readable column name, with a singular.
- Gaps of `sum_last` measures on the days used are noted.

Code only: no model prompt change, no billed eval run, no database migration. API: additive optional fields in the run result. Ships independently of `keep-money-and-mixed-bases`, and fixes the visible part on dashboards already stored.

## Capabilities

### New Capabilities

### Modified Capabilities

- `widget-run`: `leftOut`, counting before cleaning filters, gaps of `sum_last`.
- `data-notes`: note texts and order.

## Impact

`packages/backend/src/api/run-extras.ts`; `packages/frontend/src/{types.ts,messages.ts,canvas/data-notes.ts}`.
