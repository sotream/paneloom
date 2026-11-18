## Why

The designer answered with the final wording of the delete-dashboard and revoke-token dialogs and of the token expiry choices and lines. The design system is hers now; this change touches screen text and screen logic only.

## What Changes

- **Delete dashboard dialog** (list and dashboard page): body "The dashboard and its version history will be deleted. This can’t be undone." (it names nothing, so no bold name); title still "Delete “<title>”?" in curly quotes; button "Delete dashboard".
- **Revoke token dialog**: body "Apps and scripts using <name> will lose access immediately. This can’t be undone." (name in bold); button "Revoke token".
- **Token expiry options**: "30 days", "90 days" (default), "1 year" (365), "No expiration" (sends no `expiresInDays`). The API accepts an integer 1 to 365 or none; nothing changes in the backend.
- **Token dates**: the list shows "Expires 17 Nov 2027" or "Never expires"; the created dialog's meta line reads "expires 17 Nov 2027" or "never expires". One date style (day without leading zero, short English month, 4-digit year) for every date in the tab.

## Capabilities

### Modified Capabilities

- `api-tokens`: the form, the created dialog and the list requirements.
- `dialog-notice`: the danger dialog and the token dialog (the example line).

## Impact

`packages/frontend` (`Access.tsx`, `Dashboards.tsx`, `dashboard-header.tsx`), their tests, `docs/ui.md`, `CHANGELOG.md`. No backend, API, or design-system change.
