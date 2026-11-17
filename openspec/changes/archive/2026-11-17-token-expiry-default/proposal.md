## Why

New access tokens never expire unless the person picks a lifetime: the "Expires" select in Settings -> Access tokens starts on "Never". A token that lives forever is the weakest default for a credential that is shown once, copied around and forgotten. The owner decided to default to 90 days, and the designer drew the token dialog with the role and the expiry in one line.

The owner's decision of 2026-11-17, relayed by the lead:

> 3. Tokens default to 90 days (choices 30, 90, 365, Never). The created dialog and the list show the role and the expiry, per her frame.

The designer's frame (Figma file `W4Mo7g2KGL29K7iuzp0V5u`, node 383:4235, symbol 383:4218 `Dialog type=token`) shows "Access token created", the one-time notice, the token value with Copy, and the line "Role: editor · expires in 90 days".

## What Changes

- **Form**: "Expires" offers 30 days, 90 days, 365 days (the API maximum, labelled "In a year" today) and Never, in that order; the selection on open, and after each created token, is 90 days. Today the default is Never and the order puts Never first.
- **Created dialog**: the designer's wording: title "Access token created", "Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.", the token value with Copy, the line "Role: <role> · expires in <N> days" ("Role: <role> · never expires" for Never), and Done only. The type `token` of the designer's Dialog is defined by the separate change `dialog-notice`; this change owns the content and works on today's `Dialog` until that lands.
- **List**: each token shows its role and its expiry in the same words ("Role: editor · expires in 12 days"), the date of expiry, and an "Expired" mark for a token past its expiry (revoked wins).
- **API unchanged**: `POST /api/v1/tokens` without `expiresInDays` still creates a token that never expires. Only the form's starting value changes (see design.md for why, and "To confirm").
- Docs: `docs/api.md`, `docs/ui.md`, `docs/security.md` (a short note on rotation), `CHANGELOG.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-tokens`: adds the requirements for the API default, the form's default, the created dialog and the list. The existing requirement "Token lifecycle" is not changed.

## Impact

- `packages/frontend` (`src/screens/Access.tsx`, a small formatting helper, `test/access.test.tsx`), docs and the changelog. No backend change, no migration, no new endpoint.

## Out of scope

- Changing the server's default, a server-side maximum lifetime or a required expiry (see design.md, "To confirm").
- `expiresInDays: null` (not needed while the default is "never"; see design.md).
- Renewing or editing the expiry of an existing token; notifying before expiry.
- The component itself (`dialog-notice`).
