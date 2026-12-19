## Why

Two issues, one screen.

- **#1171.** In `AUTH_MODE=token` the browser keeps the API token in `sessionStorage` (`packages/frontend/src/App.tsx`), where any script on the page could read it. No script sink is known and the CSP is strict, but the token is the admin credential. The owner decided to move it out of the browser: the token is sent once, the server answers with the same sealed HttpOnly session cookie that OIDC uses, and the page never holds the token again.
- **#1165.** A failed sign-out is silent. When `POST /auth/logout` fails (the `sessions` row delete throws, `5xx`), the session is still valid, but the app loads `/` and the person believes they are signed out. The rule "the app swallows the failure" (`logout-post`, decision 3) is replaced. It now covers token mode too, because token mode gets a cookie session.

## What Changes

- New capability `token-session`: `POST /auth/token-login` checks a token and starts a server session (cookie, `sessions` row, CSRF value, `POST /auth/logout`) in `token` mode. Bearer tokens for API clients are unchanged.
- The app in token mode stores no token anywhere, signs in through the endpoint, and signs out with `POST /auth/logout`.
- A failed sign-out keeps the person on the current screen with the error Notice "Sign-out did not complete. Try again." and Sign out stays available.
- MODIFIED: `app-shell` (Sign-in and session), `app-navigation` (Account menu), `sign-in-page` (No access screen, The token stays out of sight), `roles` (No role means no access), `oidc-login` (Login and callback, Sign-out is POST only, Sign-out ends the session in the store).
- Migration `0031`: `sessions.actor_kind`. Everyone signed in with a token signs in once after the upgrade.
- Docs: `docs/security.md`, `docs/threat-model.md`, `docs/configuration.md`, `docs/ui.md`, `CHANGELOG.md`.

## Impact

Backend `auth/` (new token-session code beside `oidc.ts`, `sessions.ts`), `config.ts` (`SESSION_TTL` valid in token mode), one migration. Frontend `App.tsx`, `api.ts`. Existing tests that pin sign-out in token mode, `paneloom.token` or the `404` of `/auth/logout` in token mode change. No new dependency, no new setting, no change to the read-only rule toward user data.
