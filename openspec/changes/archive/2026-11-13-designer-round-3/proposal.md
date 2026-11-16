## Why

The designer's third round: the tooltip of a chart with several series over the target is hard to read, one filter-note reason is worded wrongly, and the bar chart should have the table button the line chart got.

## What Changes

- `LineChart` tooltip: the values of the series over the threshold are coloured `data-semantic-threshold`, and one note lists their names ("Team B, Team C above target 24 h"). It replaces the per-series "<series>: above target 24 h" notes of `series-colour-swap`. One series keeps "Above target 24 h".
- The filter-note reason for `column_hidden` reads "<label> isn’t in this widget’s data" instead of "<label> is hidden in this table". Wording only.
- `BarChart` gets the header `tableToggle` ("Show as table") in the same place as `LineChart`. It shares one state with "Show all", which moves from the bar chart to the widget frame.

## Capabilities

### Modified Capabilities

- `line-chart` (see `series-colour-swap`): the tooltip note.
- `canvas` (see `filter-not-applied-note`): the `column_hidden` reason.
- `frontend-components` (see `polish-widget-inspector`, `line-chart-followups`): the bar chart's table button.
- `widget-shell` (see `line-chart-followups`): the toggle is not specific to a line chart.

## Impact

- `packages/design-system` (`LineChart`, tooltip row colour), `packages/frontend` (`messages.ts`, canvas frame, `BarChart`), docs (`docs/ui.md`, `docs/design-system.md`), `CHANGELOG.md`. No prompt, schema, API or token change; no paid run.

## Out of scope

- A new token or colour; a different glyph (still provisional).
- Any change to which filters the server applies.
