Spec first. The code follows in pull requests after approval, one commit per task, no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Design system

- [x] 2.1 `SettingsRow` (variants `control`, `state`), tokens, stories in light and dark (773:7924)
- [x] 2.2 `ColumnRow` (773:8905) and `TokenRow` (773:8505) with stories; widths per #854; add the Lucide `ban` icon to the icon set and catalogue (for "Revoke")
- [x] 2.3 Select option `trailing` text for duplicate dashboard titles (if not already in `SearchableSelect`); Activity table header background across the chevron column
- [x] 2.4 `CHANGELOG.md`; a11y checks for the new components

## 3. Backend

- [x] 3.1 `packages/data`: `hiddenBy` (`setting` / `pattern`) next to `redacted` in introspection (Postgres, MySQL, CSV); conformance and unit tests; make sure it never reaches the model prompt
- [x] 3.2 `GET /sources/:id/schema` returns `hiddenBy`; OpenAPI document updated
- [x] 3.3 `GET /session` returns `expiresAt` (token, JWT; `null` for static, a token without expiry and a cookie session); OpenAPI; tests
- [x] 3.4 `GET /settings` and the `PUT` answer return `redactColumnsCount` to every role (names only for admin); OpenAPI; tests

## 4. Frontend

- [x] 4.1 Settings General: Theme `SettingsRow`, remove the Model section
- [x] 4.2 Data & privacy: heading, intro (remote "by", local "through"), one list with the helps, non-admin Sent / Not sent and note, read-only Hidden columns for every role (`redactColumnsCount`), remove the textarea; no "Settings saved."; row error line; new `SETTING_NOT_SAVED` text and the 400 text
- [x] 4.3 Access tokens: create dialog (radios, Select, exact date, disabled options from session `expiresAt`), table with `TokenRow`, end states and sorting, empty state, copy "access tokens", role descriptions, "Not used yet", `ban` icon on Revoke; the dialog entry and tab bar action come from #855
- [x] 4.4 Webhooks: off Notice and no button, empty state (description with the hosts), dialog hint never empty; the tab bar action follows #855
- [x] 4.5 Activity: design-system Select for the dashboard filter with date text on duplicates
- [x] 4.6 View data (`SourceOverview.tsx`): columns, no Nullable, headings per source type, hide switch (admin) with the `PUT` of the full list, `view` mark after the heading (PostgreSQL and MySQL), labels for others, pattern-hidden reason and tooltip, error row, "Show sample values" switch with disabled hints
- [x] 4.7 Update the existing tests that state the old texts; `pnpm check`; look for orphaned `cli.js serve` processes

## 4a. Answers needed before 4.x

- [x] Designer answers of #528 / #527 (2026-12-06) folded in; item 26 decided by the owner (one list per server)

## 5. Tests (tester agent, from the specs only)

- [x] 5.1 Settings: no "Settings saved."; a failed switch shows the row error line and retry; 400 line; remote confirm still works; General has no Model section
- [x] 5.2 Data & privacy as admin, editor, viewer: rows and helps, Sent / Not sent, note, no textarea, "N columns" for every role without names
- [x] 5.3 Access tokens: dialog fields and default, expiry hints with a limited token, table, revoked and expired rows sorted last, empty state, no "API tokens"
- [x] 5.4 Webhooks off and empty; Activity duplicate titles and header; View data for CSV (admin) and PostgreSQL (editor), samples on and off, hide and unhide, pattern column, failed save, viewer
- [x] 5.5 Check read-only: no call other than `PUT /settings` when hiding; run browser suites with A11Y_BROWSER set
