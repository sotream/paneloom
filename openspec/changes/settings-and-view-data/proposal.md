## Why

The designer checked the Settings and View data screens against Figma (#528) and designed the "Hide from model" toggle on the column row (#527). Today Settings shows a "Settings saved." Notice, a bullet list plus a separate block of switches, a "Columns to hide" textarea, a form-style token list and a native dashboard filter; View data has a "Nullable" column and no way to hide a column in place. This change specs her design, items 1-26 of #528 and 1-7 of #527, with the designer's answers of 2026-12-06. Spec only; code follows after approval.

## What Changes

- New design-system components `SettingsRow`, `ColumnRow`, `TokenRow` (new capability `settings-components`).
- Settings: General (Theme row, no Model section), Data & privacy (one list, "What goes to the model", Sent / Not sent for non-admins, read-only "Hidden columns"), no "Settings saved." Notice, row-level error line.
- Access tokens: create dialog, table list, end states, empty state, "access tokens" copy; expiry options limited by the signed-in credential (`GET /session` gains `expiresAt`); `GET /settings` gains `redactColumnsCount` so non-admins see "Hidden columns · N columns".
- Webhooks: off-on-the-server Notice and no button, empty state.
- Activity: design-system Select for the dashboard filter with date text on duplicate titles; header background spans the row.
- View data: no Nullable column, new column order, per-column "Hide from model" switch (admin), labels for others, pattern-hidden columns, headings, "Show sample values" hints. Schema answer gains `hiddenBy`.
- Relations: table column widths follow #854 (a delta of `page-table-widths` only drops Nullable from its scenarios), page layout, the tab bar and "Create token" / "Add webhook" as tab actions follow #855 (`page-layout-inset`; the Webhooks delta here is built on its text). Not repeated here.

## Capabilities

### New Capabilities

- `settings-components`: `SettingsRow`, `ColumnRow`, `TokenRow`.

### Modified Capabilities

- `settings-screen`, `form-components`, `source-screens`, `api-tokens`, `activity-log`, `sources-api`, `page-table-widths`; `auth` (session `expiresAt`, added requirement).

## Impact

- `packages/design-system`, `packages/frontend` (Settings, Access, Webhooks, Activity, SourceOverview, messages), `packages/data` (introspection `hiddenBy`), `packages/backend` (schema answer, session answer, settings answer). No new write path to a data source: hiding a column is the existing `PUT /api/v1/settings`.
