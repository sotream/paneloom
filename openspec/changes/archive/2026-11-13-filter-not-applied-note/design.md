## Context

`dashboardFilters.skipped` (merged) lists `{ filterId, reason }`. `not_a_target` is decided only by the Filter widget's `targets` list (the widget is not in it); nobody the widget's author chose, so it is not a failure to filter. The other three reasons are properties of the table or the value.

## Decisions

1. **Which skips show.** `column_not_in_table`, `column_hidden`, `type_mismatch`, and only while the filter has a value (a skip is only reported then, and the canvas also checks the filter is still chosen). `not_a_target` is never shown (the #143 rule says it is the `targets` list).
2. **Text.** "Not filtered by " plus the labels of the skipped filters in the filters' order, joined by ", ", after "· " in the period's style. A widget with no period shows the note alone, without the dot.
3. **Reasons** (tooltip, one line per filter, in the same order): `column_not_in_table` "No <label> column in this table"; `type_mismatch` "<label> is a <column type> here, the filter is a <filter kind>" where the column type is `date`, `number`, `text` or `yes/no` and the filter kind is `list` (select, multiselect) or `date range`; `column_hidden` "<label> is hidden in this table" (my wording, **needs the designer**). A `type_mismatch` without `columnType` (an older server) reads "<label> does not fit this column".
4. **`columnType`.** The backend already has the column when it decides; it adds `columnType` to the skipped entry for `type_mismatch` only (`date` for date and timestamp). No other reason carries it. This is metadata of the schema, never a value, and nothing new goes to a model.
5. **Design system.** `WidgetShell` takes `filterNote?: { text: string; reasons: readonly string[] }`. It renders the text after the period as a focusable element (`tabIndex 0`) with the `Tooltip`; the reasons are also the accessible description. The mark is not a button and has no action.
6. **Not dimmed.** The body and the header otherwise keep their look.
7. **N of M.** Unchanged: N counts the targets whose last result lists the filter in `applied`. Targets not run yet are in neither the count nor the note. After all runs settle, N + (targets with the note for this filter) = M, apart from targets whose run failed.

## Risks / Trade-offs

- A long list of filter labels makes the header line long; it is cut with an ellipsis on one line and the tooltip has the full list.
- The tooltip's `column_hidden` wording is a guess until the designer answers.

## Open questions

- The designer's wording for `column_hidden`.
