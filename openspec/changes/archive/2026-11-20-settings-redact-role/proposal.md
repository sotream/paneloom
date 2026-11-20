## Why

The owner decided from the designer's roles matrix that the list of hidden columns is an admin's business. Today `GET /api/v1/settings` sends `redactColumns` to every role, and Settings -> Data & privacy shows a non-admin a "Your settings" section that lists the hidden columns. The list names exactly the columns an admin judged sensitive, so it is a map of where the sensitive data is; an editor or a viewer does not need it to read or build dashboards.

## What Changes

1. **API.** `GET /api/v1/settings` and the answer of `PUT /api/v1/settings` carry `redactColumns` for an `admin` only. For an `editor` or a `viewer` (a person, a group-mapped user or an API token of that role) the key is absent. `PUT` stays admin only and keeps its body. Server-side redaction does not change: the columns stay hidden from everyone, as before.
2. **Settings -> Data & privacy.** A non-admin sees only "Where your data goes" (the model block). The read-only "Your settings" section (sample values, category values and the hidden-column list) is removed; its first two lines repeat what "Where your data goes" already says. The admin's screen is unchanged.
3. **Checked, no change.** Version history is visible to a viewer and has no Restore for any role, and the Sources page is read-only for a viewer; living scenarios already cover both (see design.md), so no scenario is added.

## Capabilities

### Modified Capabilities

- `sources-api`: ADDED "Settings show the hidden columns to an admin only" (extends "Settings", as `alerts-ui` extends it with `jobs`).
- `settings-screen`: ADDED "Data & privacy for a non-admin".

## Impact

- `packages/backend/src/api/sources.ts` (`settingsBody`), `packages/backend/src/api/openapi.ts`, `docs/api.md`, `CHANGELOG.md`.
- `packages/frontend/src/types.ts` (`redactColumns` optional), `packages/frontend/src/screens/Settings.tsx`.
- Tests: `packages/backend/test/settings-redact-role.integration.test.ts`, `packages/frontend/test/settings.test.tsx`.
- One tester test asserts `redactColumns` for a viewer and must change (listed in the pull request).
