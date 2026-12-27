## Why

Designer issue [#1263](https://github.com/sotream/paneloom/issues/1263): the designer looked for Activity near Sources and in Monitoring and did not find it in Settings; and source events are logged but shown as "Settings changed" with "—" under Dashboard, so the log looks like a log of dashboards only.

## What Changes

- Activity moves from Settings to the last tab of Monitoring (admin only). `#/settings/activity` redirects.
- The source card menu gets "Activity" (admin): the log filtered by that source.
- "Dashboard" column becomes "Where" (dashboard or source); the second filter offers Everywhere, Dashboards, Sources.
- `GET /api/v1/runs` takes `sourceId` (**API change**, additive).
- Event names say what happened to what; the second line does not repeat them. Display only: stored texts do not change.

No model prompt change, no database migration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activity-log`: place, column, filter, event names, source menu item.
- `app-navigation`: the Monitoring tab and the redirect.
- `audit-log`: reading the log by source.

## Impact

- `packages/backend/src/api/runs.ts`, `openapi.ts`, `docs/api.md`, `docs/ui.md`
- `packages/frontend/src`: `router.ts`, `screens/Alerts.tsx`, `screens/Settings.tsx`, `screens/Activity.tsx`, `screens/Sources.tsx`, `activity-texts.ts`, `api.ts`
- `packages/design-system/src/ActivityRow.tsx` (header label), perhaps `SearchableSelect.tsx` and `styles/activity.css`
