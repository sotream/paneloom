## Decisions

- **Components take finished data.** The design says the code sorts, folds `Other`, computes bar lengths and formats values. In this change that lives in pure functions of the design-system package (`foldOther`, `barRatios`, `visibleColumns`, `visibleRowCount`, `nextSort`), each with its own tests, and the components only render. This keeps the renderer in group 6 thin and the rules testable without a browser.
- **Bar length.** `ratio = value / max of the shown values`, drawn as `ratio × (track width − 1 − 4 − 64)`: 1 px for the axis, 4 for the gap, 64 reserved for the value label so the longest bar still has room for it. The scale starts at 0, with no ticks or gridlines. The length is set with a CSS custom property on the row (`--pl-bar-ratio`), which the CSP allows (it is set through the CSSOM).
- **`Other`.** The last row, whatever its value, drawn with `data-series-context` and a `text-subtle` label. Folding is allowed only when the caller says the measure is summable; otherwise the caller passes the top N and the note offers "Show all".
- **Columns.** Each column has a `priority` 1 to 3 and a `type`; a narrower widget drops priority 3 first, then 2, never 1; at most 8 columns. The component gets the width it has and shows the columns that fit; the number hidden goes into the `DataNote` summary ("3 of 3,412 · 4 columns hidden").
- **Rows that fit** = floor((body height − 32 header − 8 − 28 note) / 32).
- **Sorting.** Every header cell is a button inside `<th aria-sort>`. A click on a new column sorts it `desc`, a click on the sorted column toggles `desc` and `asc`. Missing values sort last in both directions. The component does not sort by itself: it calls `onSortChange` and shows the `sort` it is given, because the data and the sort order belong to the renderer.
- **No wrap.** Cells and labels are one line and truncate with an ellipsis; the full value is in a `Tooltip` on hover and on focus.
- **Numbers** use tabular figures (`data` text style); category and column labels do not (`label`).
- **Icons** from `lucide-react`, size 16 (`size-icon`): `ArrowUp`, `ArrowDown` for sort, `TriangleAlert` for the threshold cell. The `Delta` of the table cell is the existing `Delta` with the comparison hidden.
- **Accessibility.** The chart is a list; every row exposes "category, value" as text and the bar is decorative (`aria-hidden`). `DataNote` is plain text and a button, not a live region.

## Open questions

- For the designer, to confirm before the first release (none blocks the work):
  - A delta cell with no previous period: the component description says the text is "new", but the 8×5 example shows "No comparison" in row 5. Which one?
  - Column widths: the description says fixed per column by content type, the examples use 200, 160, 120, 100, 96, 88 and 72. What are the widths per type?
  - Sort: a third click on the sorted column, does it return to the order the data came in or stay on `asc`?
  - A bar longer than the track after a value above the max cannot happen, but a value of 0 draws a bar of length 0: should it still show a 1 px stub?
