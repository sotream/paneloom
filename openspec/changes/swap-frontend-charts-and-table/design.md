## Decisions

- **Mapping is a pure module.** `src/canvas/data-widgets.ts` (no React) turns a widget and a `RunResult` into the props of the two components and the text of their notes. The widgets in `widgets.tsx` only hold view state (sort, show all, measured height) and render. This is what the tests pin; no browser is needed.
- **Rows are read as the run returned them**, after the filters of the canvas (`rowsFor`). `RunResult.truncated` keeps its own line under the body ("Showing the first N rows. The source has more."), as today.
- **The empty, loading and error states are not touched.** `WidgetFrame` already shows the `WidgetShell` states, and the canvas shows "No data for this widget." before the body is rendered, so the two widgets never get zero rows.

### BarChart

- The category is the value of the one dimension (`formatCell`; a bar chart has no bucket); the measure is the first column of kind `measure`. `amount` is the number of the value; a value that is not a number is `NaN` and sorts last, as `foldOther` defines it. `value` is `formatValue(value, yFormat ?? "number")`, so a missing value is "–".
- `categoryOrder` `value_desc` (default): `foldOther(items, { top, summable })`, with `top` from the widget or 7 (the number the design-system story and test use; see open questions). `foldOther` returns the `other` row last; its `kind` goes to the row.
- `categoryOrder` `natural`: rows stay in the order the query returned. Nothing is folded or cut (the query `limit` is at most 50) and there is no note.
- "Show all": view state, default off. When on, the chart shows every category, largest first (or natural), with no `other` row.
- Note text, only when something was done (never an empty note):
  - folded (`summable`, more than `top` categories): `Top {top} of {n} categories; the rest summed as Other`, action "Show all";
  - cut (not `summable`, more than `top`): `Top {top} of {n} categories`, action "Show all";
  - all shown after "Show all": `All {n} categories, largest first`, action `Show top {top}`;
  - `value_desc` with `top` or fewer categories: no note.
  The noun is "categories" because the widget has no word for its dimension; the alias is a field name and is never shown.
- The body is `BarChart` only. There is no "Show as table" toggle for it: each row is a list item with the text "category, value", and the full result is in "Show query". `LineChart` keeps its toggle.
- The title of the widget is the shell title (`props.title`), as today; the accessible name of the old SVG ("Leads by stage: 4 bars") goes away with it.

### DataTable

- `columns` map one to one to `TableColumn` (`field`, `label`, `type`, `priority`, `polarity`). `previous` is used by the mapping and is not passed to the component, which has no such prop.
- Cell text by column type, with the existing `formatValue` and `formatCell`, no unit (the unit is in the label):
  - `text`: `String(value)`;
  - `number`: `formatValue(v, "number")`; `currency`: `formatValue(v, "currency")`; `percent`: `formatValue(v, "percent")` (a fraction shown times 100);
  - `date`: `formatCell(v, bucket)` with the bucket of the dimension of that field, so a month is `YYYY-MM-DD`;
  - a missing value (null, undefined, empty text) is `null`, which the table shows as "—";
  - `delta`: `{ current, previous }` from the numbers of the `field` and `previous` columns of the same row. A missing or non-numeric previous gives `previous` `null` (the table shows the no-comparison delta); a missing current gives no `current`. `polarity` comes from the column.
- `threshold`: a cell of the `threshold.field` column becomes `{ text, threshold: true }` when its number is strictly above (`above`) or strictly below (`below`) `value`; otherwise a plain string. This is the rule of `computeMeter` ("above only when over the limit"). Only that column is marked; a missing value is never marked.
- Sorting. The `sort` state starts as `props.sort`, or none, which keeps the query order. `sortRows(rows, sort, get)` runs over every fetched row, before the rows are cut, with `get` returning the number for `number`, `currency` and `percent`, the change `current - previous` for `delta`, and the raw value for `text` and `date` (ISO text sorts as time). Missing values are last in both directions, as `sortRows` defines. A header click calls `onSortChange`, which sets the state to the `Sort` the component gives (`nextSort`).
- Rows that fit: the widget body is measured with `ResizeObserver` and `visibleRowCount(height)` rows are shown. While the height is unknown (first render, or no `ResizeObserver`, as in jsdom) all rows are shown. "Show all" is view state: when on, every row is shown and the body scrolls inside the widget.
- Note (`summary`, always shown by the table): `{shown} of {n} rows`, with `n` grouped with thousands separators, plus ` · sorted by {label}, highest first` or ` · sorted by {label}, lowest first` when a sort is set (`desc` is highest first). The component appends the hidden columns itself. When rows are hidden the action is "Show all"; when all are shown after it, "Show fewer". When every row fits there is no action.
- The "Rows 1 to 10 of 25" pager and its two buttons are removed.
- The frontend passes no `width`, so the table measures its container and `columnWidths` hides what does not fit.

### View-only sort

The sort and "Show all" are `useState` in the widget. They are not written to the dashboard (no request, no new version, so no "Undo last change" entry), not sent to the backend, not put in the URL and not stored in `localStorage` or `sessionStorage`. They reset when the page is reloaded and when the widget's props change (an edit with AI gives the widget a new version of its props); a filter that changes the rows does not reset them.

### Tests

- Frontend vitest, jsdom, no browser. The mapping module is tested with plain data: folding with and without `summable`, `natural` order, "Other" last, value formatting by `yFormat`, each column type, the delta with a missing previous, the threshold above, below and at the boundary, sort with missing values, the note texts.
- Component tests render the widgets with `test/canvas-helpers.tsx` and query by role and name: header buttons and `aria-sort`, a click sorts and a second click flips, "Show all" and "Show top 7" change the rows and the note, and a sort makes no request and writes nothing to `sessionStorage`. `ResizeObserver` is stubbed in the test to give a body height; without it all rows show.
- The old tests of the SVG bar chart ("4 bars") and of table paging change their selectors to the new roles; the test "bar chart ignores the props it no longer has" is replaced by one that reads the new props. No assertion about data gets weaker.
- Layout, colours and spacing are not tested in jsdom; they are the manual check.

### Manual check (not in CI)

Compare each widget, light and dark, with its Storybook story (`packages/storybook`) and with the Figma frames, at the widths of 4, 6 and 12 columns, with: a bar chart of 4 and of 16 categories (summable and not), a long category, a table of 8 columns narrowed until columns are hidden, a delta with and without a previous value, a threshold cell, a sorted column. Differences go to the designer as a list; they are not fixed in the frontend.

## Open questions

For the owner (Andrii):

- The default `top` when the widget does not set it: 7, as in the stories. Confirm, or name another number.
- A bar chart has no "Show as table" toggle after the swap. Confirm that dropping it is acceptable.
- "Show all" on a table makes the body scroll inside the widget. Confirm, or ask for the widget to grow instead.

For the designer (Nina):

- The bar note says "Top 7 of 16 categories; the rest summed as Other" with the generic noun "categories", because the widget has no noun for its dimension. Is that right, or should the label of the dimension be used?
- With `categoryOrder` `natural` the bar chart folds and cuts nothing and has no note. Should `top` apply to it too?
- A percent cell shows up to two decimals by default. Should a percent column show one?
- After "Show all", is the action "Show top 7" (bar chart) and "Show fewer" (table) what she wants?
