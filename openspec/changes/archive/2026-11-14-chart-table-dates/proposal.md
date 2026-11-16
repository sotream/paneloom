## Why

The table view of a chart ("Show as table" on a line or bar chart, and a bar chart's "Show all") writes a bucketed date as `2025-12-01`, while the axis and the tooltip of the same widget write "1 Dec 2025" and "Dec 2025". The same date reads two ways in one widget.

## What Changes

- In the table view of a `LineChart` and a `BarChart`, a cell of a bucketed date dimension reads like the chart's own labels, with the year always written: a day or a week "1 Dec 2025" (a week by its start day), a month "Dec 2025", a quarter "Q4 2025", a year "2025", an hour "1 Dec 2025, 14:00".
- The text comes from the existing label formatters (`xLabel`, `titleOf`); no new formatter. A value that is not an ISO date stays as it is.

## Capabilities

### Modified Capabilities

- `frontend-components` (see `line-chart-followups`, `designer-round-3`): the chart table view.

## Impact

- `packages/frontend` (`canvas/line-model.ts`, `line-chart.tsx`, `data-widgets.ts`), `docs/ui.md`, `CHANGELOG.md`. No catalog, API, model or token change; no paid run.

## Out of scope

- The `DataTable` widget's own date cells and the Query tab's result table, which keep the ISO text.
