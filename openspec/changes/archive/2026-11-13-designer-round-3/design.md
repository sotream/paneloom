## Context

Three designer comments, each small. This change is spec only; the implementation PR follows its merge.

## Decisions

1. **Tooltip over the threshold.** In `ChartTooltip` a row whose series is on the bad side gets a `--breach` class that sets the value to `data-semantic-threshold`; the name and swatch keep their series colours. `notesAt` builds one note: one series `Above target 24 h`, several `<names joined by ", "> above target 24 h`, in series order, `below` when `bad` is `below`. The breach dot on the chart is unchanged. Colour is not the only signal: the note names the series. The `summary` (the live-region text) uses the same note.
2. **Contrast.** `data-semantic-threshold` on `surface-popover` (the tooltip surface), computed from the exported tokens (WCAG relative luminance): light `#a55700` on `#ffffff` is 5.3:1; dark `#f0a040` on `#26272b` is 6.97:1. Both pass 4.5:1 for normal text, so no token is added or changed and nothing needs the designer.
3. **`column_hidden` wording.** The text becomes "<label> isn’t in this widget’s data" (U+2019). The designer asked whether the filter still applies when the column exists but the table does not show it. It does: the server applies a filter to the widget's table whether or not the result lists the column, and only a redacted column (`redactColumns` or the default pattern) is skipped, as `column_hidden`; for that column the filter is really not applied. So the logic is unchanged and only the string changes (`messages.ts`, tests, `docs/ui.md`). The merged `filter-not-applied-note` change is not edited; this change modifies its requirement.
4. **Table toggle on a bar chart.** Today "Show all" is the bar chart's own local state (`useState` in `BarChart`, reset by the `key` of its props) and shows the design-system `DataTable` of every fetched row (`allRowsModel`) with the action "Show as chart". A line chart's "Show as table" is frame state (`WidgetFrame`) and shows `ChartTable`. Both are "the table of the result's columns", but the state is in two places, so a header button could not drive the bar chart's. Smallest unification: the frame's `table` state is passed to `BarChart` as `table` and `onTable`; "Show all" calls `onTable(true)`, "Show as chart" `onTable(false)`, the header button toggles the same value, and `tableToggle` is given for a `BarChart` as for a `LineChart`. The table shown is unchanged (`allRowsModel`), so nothing changes visually in table mode except the pressed header button. One effect: the `key` that reset the bar chart's state when its props changed no longer resets the frame's state; the table view stays until the person leaves it, as for a line chart.

## Risks / Trade-offs

- A bar chart with no "Show all" note now has a table button that lists the rows it already shows; it is still useful for exact values.
- The several-series note drops "<series>: " per line, so a tooltip with three series over the target is one line, not three.

## Open questions

- The glyph is still provisional (`line-chart-followups`).
