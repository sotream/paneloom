## Why

The table view of a chart is two different tables. A bar chart's ("Show all", "Show as table") is the design-system `DataTable` at the widget's full width, inside its height, with numbers right-aligned, the note "All N rows" and the action "Show as chart". A line chart's "Show as table" is a plain narrow table on the left, numbers left-aligned, no note, no way back but the header button, and it grows the card past its grid height (a 6x4 card became 648 px with 13 weekly rows). The designer asked for one table mode on all charts.

## What Changes

- The line chart's table view uses the same path as the bar chart's: `allRowsModel` (made to take a `LineChart` widget too) rendered by the design-system `DataTable`, with the date column ("Week of" and the dates as `chart-table-dates` writes them) and one column per measure, formatted by the chart's `yFormat` and right-aligned by type, the note "All N rows" and the action "Show as chart".
- The table stays inside the widget's height and scrolls inside it the way `DataTable` does; the card never grows.
- "Show as chart" and the header button clear the same frame state.

## Capabilities

### Modified Capabilities

- `frontend-components` (see `chart-table-dates`, `designer-round-3`, `designer-round-4`): the chart table view.

## Impact

- `packages/frontend` (`canvas/line-chart.tsx`, `canvas/widgets.tsx`, `canvas/data-widgets.ts`, the table styles), `docs/ui.md`, `CHANGELOG.md`. No catalog, API, prompt, design-system or token change; no paid run.

## Out of scope

- Sorting in the chart table (the bar chart's has none either); the `DataTable` widget.
