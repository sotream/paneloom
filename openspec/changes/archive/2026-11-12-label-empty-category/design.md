## Context

- `barChartModel` (`canvas/data-widgets.ts`) sets `category: formatCell(r[dim.alias], bucket)`; `formatCell(null)` is `""`. The design-system `BarRow` shows `category` as text, in a `Tooltip text={category}` and in `aria-label={`${category}, ${value}`}`, so one empty string empties all three.
- `allRowsModel` ("Show all" of a bar chart) and `dataTableModel` (`cell()`) turn a missing value into `null`, which the design-system table draws as a dash (`—`) in a `missing` cell, for every column type.
- The line chart (`charts/Charts.tsx`) labels points with `formatCell(row[dim], bucket)` (a `NULL` time bucket gives `""`), and its series names are the measure aliases (`measures.map(m => m.alias)`).
- The `Filter` widget builds its options with `String(r[alias])`, so a `NULL` shows as the text "null" and is matched as that text.

## Decisions

1. **Text.** `EMPTY_CATEGORY = "(empty)"` in `messages.ts`, English like the other messages. Parentheses make it read as a placeholder, not as a value someone typed. The wording is the spec's pick; the owner can change the constant in one place.
2. **What counts as "no value".** `null`, `undefined`, the empty string and a string of only whitespace. One helper `categoryText(v, bucket?)` in `charts/format.ts` returns `EMPTY_CATEGORY` for those and otherwise `formatCell(v, bucket)`. A real value written "(empty)" in the data is shown as is (no escaping); the collision is accepted.
3. **BarChart.** `barChartModel` uses `categoryText` for `category`. The tooltip and the accessible name follow because they are built from `category`. A folded "Other" row is unchanged. With `categoryOrder: "natural"` the label is the same. Because the label is not empty, rows that had distinct empty labels are still distinct by their index key.
4. **DataTable.** For a column whose type is `text` the cell is `EMPTY_CATEGORY` (as text, not the dash) when the value has no value; the sort key still treats it as missing (last), so sorting does not change. Number, currency, percent, date, threshold and delta columns keep their dash and empty delta. The table in "Show all" of a bar chart gets the label for its dimension columns of text type (a bucketed dimension keeps its date handling, and a missing bucket uses `categoryText` too).
5. **LineChart.** The series name does not apply: a series is a measure, not a data value. A point whose time bucket has no value gets the x label `(empty)` through `categoryText`, and so does that row of the "Show as table" view (the dimension column only; measure cells keep the existing formatting).
6. **Filter widget.** The option text of a value with no value is `(empty)`; the option's value stays the one the matching uses today (`String(r[alias])`), so what the filter does does not change, only what the person reads.
7. **Data and text elsewhere stay.** The result rows are never changed, the query and Query details are unchanged, Copy for AI has no rows, so nothing else needs the label.
8. **Tests.** `format.test`: `categoryText` for null, undefined, "", whitespace, a normal string, a bucketed date, a number. Bar chart model and a rendered chart: a `NULL` dimension gives the category `(empty)`, the row's accessible name is "(empty), 11", the tooltip text is "(empty)", and "Other" folding still counts the row; "Show all" table shows `(empty)` in the dimension cell. DataTable: a text column with `null` and with `""` shows `(empty)`, a number column with `null` still shows the dash, sorting by the text column keeps it last. Line chart: a point with a `NULL` bucket has the x label `(empty)`; the legend still lists the measure aliases. Filter: the option reads `(empty)` and choosing it keeps only those rows.

## Risks / Trade-offs

- A text column that is empty by design (an optional note) now reads "(empty)" instead of a dash. Accepted: one rule for text cells, and a dash looks like a missing number.
- A data value that really is the text "(empty)" is not told apart from a missing one.

## Open questions

- For the owner or the designer: the text `(empty)`; `(no value)` and `Unknown` are alternatives. Default: `(empty)`.
