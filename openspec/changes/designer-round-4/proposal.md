## Why

The designer's fourth round, first part: the cancelled widget, the date column of a weekly chart table, and two confirmations (the table toggle and the hidden-columns note).

## What Changes

- A cancelled widget looks like the empty state, centred, with no new shell state: title "Query cancelled", subline "You stopped it after <n> s." (whole seconds of the run, at least 1; "You stopped it." when the run had not started), and "Retry" in the footer. It replaces the ready shell with the body "Cancelled." and its own Retry.
- In the table view of a chart (`LineChart` "Show as table", `BarChart` table and "Show all") the date column of a week bucket has the header "Week of"; its cells stay "1 Dec 2025".
- Checked, no change: the table toggle already matches the designer's answer (see design.md); the DataTable note already counts the columns dropped by the cap of 8 (a test is added).
- Checked, no gap: cancelling a refine ("Edit with AI") leaves the widget and its data as they were (a test is added).

## Capabilities

### Modified Capabilities

- `canvas` (see `add-app-frontend`): the cancelled state.
- `frontend-components` (see `chart-table-dates`): the date column header.

## Impact

- `packages/frontend` (`canvas/runs.ts`, `canvas/index.tsx`, `charts`/`line-chart.tsx`, `data-widgets.ts`, `messages.ts`), `docs/ui.md`, `CHANGELOG.md`. No catalog, API, prompt, token or design-system change (the shell's empty state already takes a title, a detail, `emptyCentred` and an action); no paid run.

## Out of scope

- A cancelled state in `WidgetShell` itself; the build screen's cancel.
