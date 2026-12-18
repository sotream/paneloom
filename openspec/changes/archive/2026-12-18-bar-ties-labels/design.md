## Context

Issue #1146 (https://github.com/sotream/paneloom/issues/1146), by the designer. The four decisions below are copied from the issue as written; the choices after them are ours and the owner may overrule them.

Where the code stands today: `foldOther` (`packages/design-system/src/bars.ts`) sorts by value, keeps the top N and sums the rest into "Other (M)"; its sort is stable, so equal values keep the order of the query. `barChartModel` (`packages/frontend/src/canvas/data-widgets.ts`) builds the note "Top <kept> of <n> categories[; the rest summed as Other]". The label column is `width: 112px` in `styles/bar-chart.css` and the label already sits in a `Tooltip`. `tableModel` writes "{shown} of {n} rows" and, after "Show all", `moreSummary` switches the note to "{k} of {n} rows" and "All {n} rows" with the scroll (`DataTable.tsx`). The run result carries `rowCount` and `truncated: boolean` and no total.

## Decisions of the designer (issue #1146, verbatim)

### 1. Other stays a bar; the note says how much the top covers

Decision: Other stays the last bar at its true length, even when it is the longest. The note adds the share the shown categories make of the total: "Top 6 of 15 categories · 40% of total". Shares are computed by code from the query result, as for part-to-whole bars (decision 17 Nov).

Why: A large Other is often the finding itself: a long tail with no dominant category (revenue spread over many customers, traffic over many sources). Hiding or clipping it would hide that. The share makes the size of the tail readable as a number; "Show all" or the table covers comparing the top categories with each other.

Rejected:
- Hiding the Other bar when it is the longest (hides the long-tail finding).
- A clipped Other bar with a break mark (distorts proportions, new primitive).
- Scaling to the top categories and letting Other run past the edge.

### 2. No arbitrary cut on ties; equal values are said in words

Decision: When the value at the cut-off is shared by categories that do not fit, tied categories are ordered alphabetically and the note says so: "Top 6 of 15 categories · 9 more tied at 1". When every value is equal, the note reads "15 categories, all at 1".

Why: Cutting a tie by database order invents a ranking that is not in the data and can change between runs. When all values are equal, that equality is the answer to the question, and the bars alone (all the same length) do not say it clearly.

Rejected: Keeping the order the query returned; flagging the widget as low confidence (the model was not unsure, the request was literal).

### 3. The label column grows with the widget width

Decision: Label column = 30% of the chart width, at least 112 px, at most 240 px. A truncated label shows its full text in a tooltip on hover and focus.

Why: 112 px was sized for 6×4. On wide widgets the space stays empty while labels become unreadable, and labels that differ only at the end truncate to the same text.

Rejected: Wrapping labels onto two lines (breaks the fixed 28 px row step).

Supersedes the fixed 112 px label column (decision 8 Nov).

### 4. The table row count describes the data, not the viewport

Decision: The DataTable note reads "15 rows", the same whatever the scroll position, the widget height, or whether the table opened from "Show all" or the header toggle. "N of M rows" appears only when the query itself returned fewer rows than exist (e.g. a row limit: "500 of 12,480 rows"). Scrollability is shown by the table itself: the faded last row and the scrollbar.

Why: The note now counts the rows in view. While scrolling it reads "5 of 15" with 6 rows visible and switches to "All 15 rows" at the bottom with the same rows on screen. Right after "Show all" it reads as if not everything is shown. A viewport count would also have to follow manual resizing.

Rejected:
- A viewport counter that updates on scroll and resize.
- "Scroll for more" text (duplicates the fade, has to track the scroll end and resizing).
- "All 15 rows": "All" only makes sense after "Show all"; one wording for every table is simpler.

## Where the logic lives

All in code, from the run result, no model: the tie order and the cut in `foldOther` (`bars.ts`; the frontend today passes the row index as its `category`, so the item needs a separate tie key, the shown label); the share, the tie count and the note text in `barChartModel` (`data-widgets.ts`), formatted by the percent rule added to `number-formats`; the label width in CSS (`width: clamp(112px, 30%, 240px)` on the row's label, % of the row, which is the chart width); the row note of a table in `tableModel` and `allRowsModel`. `visibleBarCount` and the note height (one 28 px line) do not change. `DataNote` already joins nothing: the parts are written into one summary string with " · ", and a long summary is cut with an ellipsis (the tie part may then be cut on a narrow widget; accepted).

## Choices where the issue is silent

- The shown value in a tie or an all-equal note ("tied at 1", "all at 1") is the bar's own value text (the compact label of "A bar chart's labels share one format"), so "all at UAH 1" for a currency measure and "all at 40%" for a percent.
- The share is the sum of the shown categories (Other excluded) over the sum of all fetched categories. It is written only for a `summable` measure whose values are all finite and not below 0, with a total above 0; otherwise the note has no share part.
- The note parts come in the order: count, share, ties ("Top 6 of 15 categories · 40% of total · 9 more tied at 1").
- Equal values are ordered by category text, A to Z, `Intl.Collator("en", { numeric: true })`, in every value-ordered chart (also when nothing is cut), so the order never depends on the database. An empty category sorts by its label "(No <field label>)". `natural` order is untouched.
- Ties are noted when the first category not kept has the value of the last kept one. The count is every category not kept with that value, the ones summed into Other included.
- The all-equal note replaces the "Top …" note: "15 categories, all at 1" (no share, it would only say k/n), with "Show all". It shows only where a note shows today (some rows are cut); a chart whose rows all fit has no note.
- `Other (M)` row, label "Other (9)", and the rest of `BarRow` are unchanged.
- The table note is "{n} rows" (n grouped as before, "12,480"), then the sort text, then the hidden-columns suffix as before. "Show all" and "Show fewer" stay on a `DataTable` widget when rows are hidden; only the count text changes. "1 rows" is not special-cased as today.
- The line "Showing the first N rows. The source has more." under a truncated result stays.
- The `moreSummary` prop of the design-system `DataTable` goes away; its only users are the two calls in `widgets.tsx`.

## Open points for the owner

1. **The old tail "; the rest summed as Other".** The issue's example note is "Top 6 of 15 categories · 40% of total", without it. Recommended: drop it for a summable chart (the row "Other (9)" and the share say it); a non-summable chart keeps "Top 7 of 12 categories" with no share. Alternative: keep it and add the share after it.
2. **Share for a measure that is not summable, or has negative values.** Recommended: no share part (an average or a ratio has no total).
3. **Share rounding.** Recommended: whole percent, en-US; a share that is above 0 and rounds to 0 reads "<1% of total"; one that rounds to 100 but is below it reads "99% of total"; exactly 100 reads "100% of total". The rule goes into `number-formats`.
4. **Combined order of the note.** Recommended: count · share · ties, as above.
5. **All values equal.** Recommended: "15 categories, all at 1" replaces the whole "Top …" text, no share.
6. **Number format of the tied value.** Recommended: the bar's own value text (compact, with the measure's format and currency).
7. **Tooltip of a truncated label.** The design system already has `Tooltip` (500 ms on hover, at once on keyboard focus, `anchor` keeps the child in place when there is no text), and `BarRow` already wraps the label in it. Recommended: reuse it; the label has the tooltip text and a tab stop only while it is truncated (measured with the box and a `ResizeObserver`), as a shortened value has today; no native `title`.
8. **"N of M rows" needs M.** The run result has `rowCount` and `truncated: boolean` (the adapters read one row past `maxRows`, 10,000 by default) and no total; a widget's own `limit` ("Top 10") is part of the query and does not truncate. The smallest source of M is a separate `count(*)` read per truncated run, a new adapter call under the cost guard and the read-only rule, not something to add casually. Recommended for this change: when `truncated` is true the note reads "First 10,000 rows" (the count in `rowCount`), the same fact as the line under the table; "N of M" waits for an owner decision on the count. When not truncated: "15 rows".
9. **Tie order language.** Recommended: English collation, numeric-aware ("Item 2" before "Item 10"); other locales are out of scope as everywhere in the app.
10. **A narrow chart.** At a width where 30% is below 112 px the label stays 112 px (the minimum wins), as today.

## Conflicts with the current spec

- `bar-chart` "BarRow": the label is 112 px wide (decision of 8 Nov); superseded.
- `bar-chart` "Folding into Other" and `frontend-components` "Bar chart is the design-system component": the note "…; the rest summed as Other" and the scenarios that quote it (open point 1); the stable sort for equal values.
- `frontend-components` "Table sort and rows that fit" and "Show all switches a bar chart to a table": "{shown} of {n} rows", "{k} of {n} rows", "All {n} rows".
- `data-table` "A table that scrolls shows that it does": the note that switches with the scroll (`moreSummary`).
- The "decision 17 Nov" on part-to-whole shares quoted by the issue is not in `openspec/specs`; this change writes the share rule down.

## Owner decision (18 Dec)

The owner approved the open points as recommended above. For point 8, a truncated result reads "First 10,000 rows" and otherwise "{n} rows"; "N of M rows" with a separate count waits for its own issue.
