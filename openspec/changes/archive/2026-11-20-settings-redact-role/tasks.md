## 1. Spec

- [x] 1.1 This change: proposal, design (omit, not empty; consumers; the existing viewer scenarios), tasks, deltas

## 2. Backend

- [x] 2.1 `api/sources.ts` `settingsBody`: `redactColumns` for an admin only, with the actor threaded by `alerts-ui`; redaction unchanged
- [x] 2.2 `api/openapi.ts` summaries, `docs/api.md`, `CHANGELOG.md`
- [x] 2.3 `test/settings-redact-role.integration.test.ts`: admin, editor and viewer tokens on `GET`; the `PUT` answer by role; editor and viewer `PUT` is `403`; the column stays hidden in a viewer's schema

## 3. Frontend

- [x] 3.1 `types.ts`: `redactColumns` optional; `screens/Settings.tsx`: a non-admin sees only "Where your data goes" ("Your settings" removed)
- [x] 3.2 `test/settings.test.tsx`: viewer and editor see one section and no hidden columns; the admin form is unchanged
