## Context

`BarChart` (`widgets.tsx`) renders `allRowsModel(widget, result)` through the design-system `DataTable` inside `div.data-table.data-table--all`. `LineChart` (`line-chart.tsx`) renders `ChartTable`, the plain `Table` of `ui/`, with cells as text and no height rule, so it is neither right-aligned nor bounded.

## Decisions

1. **One path.** `allRowsModel` becomes the model of both charts: its widget type is `BarChart | LineChart`, since it only reads `props.yFormat`, `query.dimensions` and the result. For a line chart every measure column takes `yFormat` and the money fraction is decided over all measure columns (a bar chart has one). The date column keeps the header and cells of `chart-table-dates` and `designer-round-4`.
2. **One view.** The wrapper that draws the model (`div.data-table.data-table--all` with `DataTable`, the note and the action) is one function used by both widgets, so the two cannot drift again. `LineChart` takes `onTable` as `BarChart` does: "Show as chart" calls `onTable(false)`; the header button still toggles the same frame state.
3. **Height.** `data-table--all` is what keeps the bar chart's table inside its widget and lets it scroll with the note pinned (the same `DataTable` rules); the line chart gets it by using the same wrapper. The line chart's own measuring (`ResizeObserver` on the chart box) is not mounted in table view and mounts again when the chart returns, as today.
4. **The old `ChartTable` and its `Table` use are removed.**

## Risks / Trade-offs

- A line chart with a long series shows its rows in `DataTable`'s scrolling body; it is the same behaviour as a bar chart with 16 rows.
