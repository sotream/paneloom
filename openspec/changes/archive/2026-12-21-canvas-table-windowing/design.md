## Context

Read first: `docs/spec.md`, `data-table` ("DataTable", "Column widths", "Rows and columns that fit", "A table that scrolls shows that it does", "The table body scrolls, the notes stay", "A canvas table always scrolls"), `page-table-widths` ("A column is as wide as its content"), `frontend-components` ("Table sort and rows that fit", "The note of a table", "One table mode for every chart"), the archived `widget-content-fit` (#1189, the notes block and the scroll area).

What the code does today:

- `packages/design-system/src/DataTable.tsx` draws one `<tr>` per row of `rows` inside a `ScrollArea` (a focusable `region` named by `scrollLabel`) with a sticky header. `columnWidths` (`table.ts`) gives number-like columns 72 to 120 px and shares the rest among the text columns; the table fills the widget.
- Every cell is a `TableCell` with a `Tooltip` and one line that truncates (`.pl-td__text`), 32 px high. Rows never wrap, so a fixed row height already holds.
- `packages/frontend/src/canvas/widgets.tsx` sorts with `sortRows` on every click and formats every cell of every row; the same `DataTable` draws the table view of a `LineChart` and a `BarChart`.
- Measured before this change on 10,000 × 8 in headless Chrome: first render 1.4–1.7 s, a sort click 1.7–2.0 s. `content-visibility` was a no-op and was removed.

## Decisions

### 1. The rules (designer, #1204)

Source: https://github.com/sotream/paneloom/issues/1204 (comment of 21 Dec). Copied as written.

Decision: yes, window the rows.

**Measure**
- On the same 10,000 × 8 table in headless Chrome: first render and a sort click each under 100 ms of blocked main thread.

**Rules**
- Fixed row height (32). Column widths in the canvas table follow the page-table rule: as wide as the longest value, header included, at most 280 px. Only a value longer than that is truncated, with the full text in a tooltip.
- Column widths are computed once per result from the whole result (by string length, not from the DOM) and do not change on scroll or sort.
- Sticky header stays; the scroll height stands for all rows (spacer rows).
- Accessibility: `aria-rowcount` = total rows + header, `aria-rowindex` on every rendered row; the scroll area is focusable; ↑ ↓ PgUp PgDn Home End move through the rows, End reaches the last row; the footer count ("N rows") stays.

**Why**
- Windowing needs a fixed row height, so cells cannot wrap.
- Column widths taken from the visible slice would jump while the person scrolls.

**Accepted cost**
- Browser find (Ctrl+F) only sees rendered rows.

**Rejected**
- Pagination ("Show all" is gone and the widget height is fixed, #1189).
- Rendering everything up to a cap and windowing only above it (two modes).

Issue: https://github.com/sotream/paneloom/issues/1204 (related: https://github.com/sotream/paneloom/issues/1189)

### 2. Engineering: a hand-written window, no dependency

Decision: `DataTable` with `scrollLabel` always windows, at any row count (one mode). The rows are `ROW_HEIGHT = 32` px, so the first row in view is `floor(scrollTop / 32)` and the last is `ceil((scrollTop + clientHeight) / 32)`. The body draws those rows plus an overscan of `OVERSCAN = 8` rows above and below, between two spacer rows (`<tr aria-hidden="true">` with one empty `<td colSpan>` whose height is `start × 32` and `(n − end) × 32`). The header is the sticky `thead` of today, inside the same scrolling element, so the scroll height is `32 + n × 32` for every row. The scroll handler reads `scrollTop` and sets the first row index in state only when it changes by a whole row (no render per pixel); `clientHeight` comes from the `ResizeObserver` the table already has. Where the height is unknown (no layout, as in jsdom) it draws the first 40 rows.

Why: with a fixed height the window is arithmetic; a dependency (`react-window`, `@tanstack/virtual`) would be code and weight for four lines. The 8-row overscan covers a fast wheel flick without a blank frame (a row is one `<tr>` of 8 cells; 8 + 8 + ~10 in view is about 26 rows, which is 208 cells).

Rejected: a virtual-list library (a dependency for arithmetic); `content-visibility` (measured, no change); a cap with two modes (rejected by the designer).

### 3. Engineering: widths from string length, once per result

Decision: a new function `measureColumns(columns, rows)` in `table.ts` returns, per column, the longest string length among the header label and every formatted value of the whole result, and it is read through a `useMemo` keyed on the result's rows, not on the sorted array. The frontend model builds the sorted array from the same rows, so it passes the result's measure (a new optional prop `measure` of `DataTable`); a table without the prop (a story, a chart's table view) measures its own `rows` once with a `useMemo`. The width of a column is the larger of `7 × h + 20` (the header's characters and 20 px for the sort arrow) and `7 × v` (the longest value), plus 16 px of padding (the estimate of "Column widths" today, 7 px a character), at least 72 and at most 280 px. A delta cell is measured by its formatted text. No DOM is read.

Why: the widths then depend on the set of values, never on their order or on the slice in view, so they cannot change on scroll or sort. One pass of string lengths over 80,000 cells is a few milliseconds and runs only when the result changes.

Rejected: measuring the DOM (it only knows the rendered rows); a different estimate per font (a character is 7 px as before; `tabular-nums` figures are close, and a wrong guess is cut with a tooltip, not wrapped).

### 4. Engineering: widths replace the shares of the text columns

Decision: the shares (the first text column twice the others, the spare width given to the text columns) are removed for a table with `scrollLabel`. Every column is as wide as its content within 72 to 280 px, and the table is as wide as its columns. A table that is narrower than the widget sits at its start (as a page table without a fill column, `page-table-widths`); one that is wider scrolls sideways inside the scroll area, with the header still sticky. `columnWidths` still hides columns by priority, now counting the widths above, so the hidden-columns suffix of the note still means "these did not fit". A table without `scrollLabel` (a story of the plain look) keeps today's `columnWidths`; the canvas always passes `scrollLabel`.

Why: "as wide as the longest value" and "the full text in a tooltip for a value past 280" are the page-table rule, which the designer asked for. A stretched text column would give a width that depends on the widget, and the table's widths would change on a resize.

### 5. Engineering: the tooltip

Decision: unchanged in kind. A text cell keeps its `Tooltip` with the full text; with the new widths only a value whose text is longer than the column's room (`floor((width − 16) / 7)` characters, which is above 37 at the maximum) shows an ellipsis, and only then does the tooltip say more than the cell. A tooltip is on hover only (cells are not focusable); the full text is in the DOM for a screen reader.

Why: the tooltip already exists and a windowed table draws only about 26 rows, so its cost is gone.

### 6. Engineering: keyboard

Decision: the scroll area (`role="region"`, `tabIndex 0`, `aria-label` = `scrollLabel` as today) takes the keys only when it is the event's target (a focused header button keeps its own keys). There is no active row; the keys move the scroll by whole rows, and the list stays what a screen reader reads:

- ↑ ↓: one row (32 px).
- PgUp PgDn: the rows in view less one, at least one row.
- Home: `scrollTop = 0`. End: `scrollTop = scrollHeight − clientHeight`, so the last row is whole at the bottom, and the window renders it (the tail of the window is `n`).
- Each key calls `preventDefault`. A key with Ctrl, Alt or Meta is left to the browser. Shift is ignored.

Why: the designer wrote "move through the rows"; moving the scroll by the row is the model that needs no focus management for 10,000 rows. It is also what the browser does for a focusable scroller, made exact to the row so that End does not stop short of the last row (the sticky header and the spacer rows would otherwise shift the native amounts).

### 7. Engineering: accessibility

Decision: the `<table>` keeps native semantics and gets `aria-rowcount = n + 1`. Every drawn row has `aria-rowindex`: the header 1, a body row `i + 2` (`i` is the index in the sorted order, from 0). The two spacer rows are `aria-hidden="true"`. Sorting keeps `aria-sort` on the header. The note "N rows" is outside the scroll and says `n` at every scroll position, as today.

### 8. Engineering: sort

Decision: a click still sorts every row (`sortRows`, a stable sort of 10,000 items, a few milliseconds); the rows are formatted for the window only, by a function of the row (the model keeps raw values and `formatRow(row)`; the first measure pass is the only time every cell is formatted, once per result). After a sort the scroll goes to the top, and the widths stay.

### 9. Engineering: how the 100 ms is measured

Decision: a browser test in headless Chrome (Playwright, the tester suites' setup) with a fixture of 10,000 rows × 8 columns (two text, one long text with some values above 37 characters, three numbers, a date, a delta), served by a stub run so that no model or source is involved. It reads the main thread's busy time with the DevTools protocol, not with timers inside the page:

1. `Performance.enable`; the baseline is `Performance.getMetrics` `TaskDuration` right after the stubbed run result has been fulfilled to the page; the end is two animation frames after the first body row is visible; the figure is the difference. A PerformanceObserver for `longtask` (installed with `addInitScript`) sums `max(0, duration − 50)` as the second reading.
2. First render: a fresh page each time, 5 pages, the median.
3. Sort click: with the table in view, a click on a number header, then on a text header, then the same two again, 5 clicks in all (the first sort is not discarded: the designer measures a sort click, cold or warm), the median.
4. Both medians SHALL be under 100 ms of `TaskDuration` and the long-task total SHALL be 0 for the render and for the sort. No CPU throttling, no slack factor; the test runs alone (no other suite in parallel), the machine's load is the tester's to note.

Why: `TaskDuration` counts the work of the main thread, which is what "blocked" means, and it does not include waiting for the network or a paint on another thread. The median of five takes out one slow run without hiding a regression.

Rejected: `performance.now()` around the click (it misses the commit and the layout after it); a lab score such as Lighthouse (it measures a page load, not a click).

## Risks

- Formatting 80,000 cells once to measure them is part of the first render's budget. If the pass takes more than about 40 ms the implementer says so before building anything else: the design's option is measuring the raw values by their type (a number's length from its integer part and decimals) instead of formatting them, which `measureColumns` already hides behind one function.
- Ctrl+F finds only the drawn rows (the accepted cost).

## Open questions for the designer

Each is a question she has not answered; the default ships and can be changed in a follow-up.

1. **The sort sends the table to the top.**
   - Where: a canvas table with many rows, scrolled down, the person clicks a header ("MRR, $").
   - Why it is a question: the order of the rows changes, so the row the person looked at is no longer there; there is no right place to stay.
   - Options: (a) the table jumps to the first row, the new top of the order; (b) it stays at the same scroll position, so the person sees other rows with no sign that it was sorted.
   - Default: (a), the first row.

2. **A table wider than its widget.**
   - Where: a table of eight columns with long text, in a 12 × 5 widget (about 1040 px).
   - Why it is a question: with "as wide as the longest value, up to 280 px" the columns can add up to more than the widget, even after the less important columns are hidden.
   - Options: (a) the table scrolls sideways, the header stays on top, no value is cut before 280 px; (b) the widest columns are narrowed to fit, so more values end with an ellipsis and a tooltip.
   - Default: (a), a sideways scroll.

3. **A table narrower than its widget.**
   - Where: a table with three short columns in a wide widget.
   - Why it is a question: today the text columns stretch and the table fills the card; the rule "as wide as the longest value" says the column stops there. Stretching would make widths depend on the widget, not on the data.
   - Options: (a) the table is only as wide as its columns and the rest of the card is empty on the right (as a page table); (b) the last column takes the spare width, so the table fills the card as before.
   - Default: (a), empty space on the right.

4. **Keys scroll; no row is highlighted.**
   - Where: the table's scroll area has focus (a ring around it) and the person presses ↓.
   - Why it is a question: "move through the rows" can mean a selected row with a highlight that moves, or the scroll moving by a row; the first needs a visible "current row" the design does not have.
   - Options: (a) the rows scroll by one, a page, to the first or to the last; no row is marked; (b) a marked current row moves, and the table scrolls to keep it in view.
   - Default: (a), no marked row.

5. **The tooltip for a keyboard.**
   - Where: a long value cut with "…" in a canvas table.
   - Why it is a question: the tooltip shows on hover; a cell is not a tab stop, so a keyboard user does not get it (a screen reader reads the whole text).
   - Options: (a) hover only, as today; (b) every cell with a cut value becomes a tab stop (with 10,000 rows that is many stops, and the window would have to keep the one that has focus).
   - Default: (a), hover only.

6. **The table view of a chart is windowed too.**
   - Where: "Show as table" of a line or bar chart with many rows.
   - Why it is a question: the issue says "canvas table"; the chart's table view is the same component, so it gets the same fixed rows, the 280 px widths and the windowing.
   - Options: (a) the same for all three (one component, one rule); (b) only the table widget; the charts' tables keep every row drawn and today's widths.
   - Default: (a), the same.

## Notes at archive (21 Dec 2026)

- Ellipsis: column widths are sized with an estimate of 7 px per character, but real glyphs are narrower, so a 46-character note can fit in a 280 px column uncut. The scenario now says a value wider than the room of its column ends with an ellipsis, not "longer than 37 characters".
- Speed: the measuring pass first cost about 300 ms on 10,000 × 8, almost all of it building a new `Intl.NumberFormat` per number cell. `formatValue` now caches one formatter per option set; first render is about 45 ms and a sort about 13 ms in the harness.
- Spacer rows: both `aria-hidden` spacer rows are always drawn, at zero height at the ends.
- Fit: the priority fit uses the scroll view's content box, so the scrollbar track never causes a sideways scrollbar on its own; a new result scrolls back to the top.
- Left for later: `dataTableModel` and `allRowsModel` in `packages/frontend/src/canvas/data-widgets.ts` have no production caller; `tester-bar-ties-labels.test.ts` still imports them. Move that test to `dataTableSource`/`allRowsSource`, then delete both with their tests.
