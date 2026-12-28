## Why

Designer issue [#1263](https://github.com/sotream/paneloom/issues/1263) was reopened: three of her points are not in `main`. The Activity table scrolls sideways on a wide screen and hides "Show details"; three removed value rules look the same; a new source reads "Source changed". The first change is `archive/2026-12-27-activity-in-monitoring`.

## What Changes

- The Activity table is 960 px with fixed columns; in a narrow window Event shrinks to 240 px, then the table scrolls with the chevron pinned. ⋯ is pinned the same way in Alerts and Reports.
- A removed rule writes "Value rule removed (3 spellings) in “channel”". New entries only.
- A new source reads "Source added" over its type ("CSV").

No model prompt change, no database migration, no API shape change (only the stored text of one kind of audit entry gets longer).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activity-log`: column widths, narrow window, "Source added", second line.
- `page-table-widths`: Activity columns are fixed, Event takes the rest.
- `app-navigation`: Activity is always 960 px; pinned actions column.
- `value-rules`: the removal text carries the count of spellings.

## Impact

- `packages/design-system/src/ActivityRow.tsx`, `styles/activity.css`, `styles/alerts.css`
- `packages/frontend/src/activity-texts.ts`
- `packages/backend/src/api/value-rules.ts`
- `packages/storybook/layout`, `docs/ui.md`
- Land before `chat-waiting-and-page-polish`: both change `page-table-widths` "At most one fill column" and `app-navigation` "Table width".
