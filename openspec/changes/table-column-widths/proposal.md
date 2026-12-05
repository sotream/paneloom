## Why

Designer issue #854 (https://github.com/sotream/paneloom/issues/854): page tables stretch to the full content width and share the spare width between text columns, so short columns end up far apart (View data: a column name 300 px from its "Hide from model" switch; Reports: "Daily ops" 500 px from its schedule). The design system and the app `Table` use `width: 100%` with `table-layout: fixed` and fixed column widths.

## What Changes

- New capability `page-table-widths`: the eight rules of the issue (content width within a min and max, name-like columns at most 280 px and wrapping, two-line cells measured by the longer line, at most one fill column, a table with no fill column is as wide as its columns and sits at the start, identifiers wrap after `_`, stacked tables share widths, overflow unchanged, widget tables out of scope).
- `alert-components` "The list rows" and `activity-log` "The Activity list" lose their fixed column widths and say which column fills (none for Alerts, Reports, Webhooks; Event for Activity). Existing scenarios kept.
- Not in this change: page layout and content width (#855), and the Access tokens tab becoming a table (#528). The rules apply to Access tokens when that lands.

## Capabilities

### New Capabilities

- `page-table-widths`: column widths of page tables.

### Modified Capabilities

- `alert-components`: "The list rows" (widths).
- `activity-log`: "The Activity list" (widths).

## Impact

- `packages/design-system/src/styles/alerts.css` (`.pl-jobs`), `styles/activity.css` (`.pl-activity`), `JobRows.tsx`, `ActivityRow.tsx`, the app `Table` in `packages/frontend/src/ui/index.tsx` and `ui.css`, `screens/SourceOverview.tsx`, the stories of the row components, `CHANGELOG.md`.
- `columnWidths` in `packages/design-system/src/table.ts` is the widget table's and is not changed.
- No prompt text change, no billed run, no data-source access.
