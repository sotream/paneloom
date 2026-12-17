## Why

Two human texts still show raw names. The missing-values note reads "9 of 3,436 ariel product metrics have no mrr usd" and Query details reads "Aggregation: Sum of Mrr usd". The designer decided on issue #1106, item 3 (https://github.com/sotream/paneloom/issues/1106): use the widget's label for the measure ("MRR, $"), and "rows" when the table has no human name for its records.

## What Changes

- The missing-values note reads "<missing> of <total> rows have no <label>" with the measure's label. The noun is always "rows": no spec or code names a table's records for a person, so no table has a human name for them.
- Query details Aggregation writes the measure as "<Sum of|Average of|...> <label>" when the widget stores a label for it; with no stored label it uses the human name of the field.
- The label of a measure is the stored label of the widget: the `label` of the `DataTable` column that shows the measure, or the `title` of a `KpiCard`. No label is derived or stored anew.
- `humanField` writes `mrr`, `arr`, `kpi` and `roi` in capitals (owner decision), on every screen.
- Not changed: the non-positive and repeats notes, the grouping and filter lines, "Copy for AI", `describeQuery`, `queryDetails`, and the `sum_last` line of `snapshot-measures`.

## Impact

- Specs: `data-notes` (the missing-values requirement modified), `readable-names` (the rule modified), `query-details` (one requirement added).
- Code: `packages/catalog/src/reading.ts` and `describe-query.ts` (a stored-label lookup, `readableNaming.measure`), `packages/frontend/src/messages.ts` (`missingNote`), `packages/frontend/src/canvas/data-notes.ts`; tests in both packages.
