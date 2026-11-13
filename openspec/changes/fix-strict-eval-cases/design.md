## Decisions

1. **`component` as one or many.** In `has_component`, `limit_at_most` and `result_values`, `component` is a string (as today) or a non-empty array of component names; a widget counts when its component is any of them.
   - `has_component`: counts the widgets of any listed component (the `min` rule is unchanged).
   - `limit_at_most`: considers the widgets of any listed component; at least one must exist and every one of them must have `query.limit` at most `n`. A bar chart with limit 6 fails it, as a table would.
   - `result_values`: takes the first widget of any listed component and compares its executed rows with `values` as before.
   `result_scalar` and `result_row_count` keep a single string (not asked for).
2. **Case-file validation.** `load` in `cases.ts` checks every `component` field: a string, or (only for the three checks above) a non-empty array of strings, each one a component the catalog knows. A bad case file throws at load, as the category check does.
3. **`crm-created-in-month`.** `anyOf` gets `{ "op": "between" }` next to `gte` and `gt` on `created_at`. The static check cannot see the value (a `between` with `2026-02-28` would still compile half-open, and with `T23:59:59` it is correct for the seed), so `result_scalar` 48 still guards the answer in execute mode.
4. **`infra-top-3-cpu-hosts`.** `has_component`, `limit_at_most` and `result_values` use `["DataTable", "BarChart"]`; `limit_at_most` keeps `n` 3. The `result_values` rows (`db-1`, `batch-1`, `db-2` with their averages) are the same for both components, since a bar chart of the top three returns the same three rows.
5. **Baseline.** Changing a case changes what a run measures. The committed run records are not edited; the next owner run is the new baseline.
6. **Tests.** The three checks with a string, an array that matches, an array with no match, an empty array, and `limit_at_most` failing for a `BarChart` with limit 6 and passing with limit 3; `result_values` with an array in execute mode; the case loader rejecting a non-component name, an empty array, and an array on a check that takes one string; both case files load; the scripted run stays 58 of 58.
