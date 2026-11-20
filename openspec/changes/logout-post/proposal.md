## Why

Sign-out is logout CSRF today. `auth/oidc.ts` registers one handler for `GET /auth/logout` and `POST /auth/logout`. It checks nothing and answers `Set-Cookie: paneloom_session=; Max-Age=0` with a `302` to `/`. The attack does not need the person's cookie, because the deletion is in the answer. So any other site can sign a person out: a link, a redirect, a `window.open` or an auto-submitted form (a top-level navigation, where a `SameSite=Lax` cookie may be set and cleared) is enough. The app links to the GET route in two places: the account menu (`App.tsx`, `window.location.assign("/auth/logout")`) and the No access screen (`screens/NoAccess.tsx`, a `LinkButton href="/auth/logout"`). The owner decided that sign-out SHALL be POST only.

## What changes

1. **`POST /auth/logout` needs the session and its CSRF value.** It signs out only when the request carries a valid session cookie, the `x-paneloom-csrf` header equal to that session's CSRF value, and an `Origin` that is absent or `PUBLIC_URL`. This is the same rule the API applies to every change from a cookie session. If any part is missing or wrong, the answer is `403` `{"error":"csrf"}` with no `Set-Cookie`, and the session keeps working. A good request answers as today: `302` to `/` with the session cookie cleared.
2. **`GET /auth/logout` no longer exists.** The GET route is removed, so `GET` and `HEAD` get the server's ordinary `404` `{"error":"not_found"}` with no `Set-Cookie`. There is no special handler. There are no real users yet, so no old caller needs a softer answer.
3. **The app signs out with `fetch`.** It sends `POST /auth/logout` with the in-memory CSRF value and then loads `/`. The account menu item and the No access button keep their look and text. The No access "Sign out" becomes a native `button` with the same classes. Token mode is unchanged: it clears the stored token and calls nothing on the server.
4. **The No access answer carries the CSRF value.** A cookie session with the role `none` cannot read `GET /api/v1/session` (it answers `403` `no_access`). So that `403` also carries `csrf` for a cookie session, the same value `GET /api/v1/session` gives other roles. Otherwise a person with no role could not sign out.
5. **Docs and tests.** `docs/api.md`, `docs/security.md`, `docs/ui.md` and `CHANGELOG.md`. The implementer updates their own tests that call the old routes. The tester gets a black-box group that proves a cross-site GET or POST, and a POST without the CSRF value, sign no one out, and that a proper POST does.

No change to the cookie flags, to the sign-in, to token mode's `404` for `/auth/*`, or to the provider: there is no RP-initiated logout today and none is added (design, "Not in this change").

## Capabilities

### Added Capabilities

None.

### Modified Capabilities

- `oidc-login`: "Login and callback" (whole; the logout sentence moves to the new requirement). Added requirement: "Sign-out is POST only".
- `roles`: "No role means no access" (whole). The `no_access` answer carries `csrf` for a cookie session. The screen is now named by reference to `sign-in-page`, so the screen's text is kept in one place; the old copy still said "Ask an administrator".
- `sign-in-page`: "The No access screen" (whole).
- `app-navigation`: "Account menu" (whole; the text of `designer-review-5`).

Archive order: after `sign-in-page` (it adds "The No access screen" and modifies "Login and callback") and after `designer-review-5` (its "Account menu" is the text modified here).

## Impact

- **Backend:** `packages/backend/src/auth/oidc.ts` (the logout routes), `packages/backend/src/auth/index.ts` (the CSRF rule as one function that both callers use), `packages/backend/src/api/index.ts` (`csrf` in the `no_access` answer).
- **Frontend:** `packages/frontend/src/api.ts` (a `signOut` call; the CSRF value read from the `no_access` answer), `packages/frontend/src/App.tsx`, `packages/frontend/src/screens/NoAccess.tsx`.
- **Docs:** `docs/api.md`, `docs/security.md`, `docs/ui.md`, `CHANGELOG.md`.
- **Tests:** the implementer's `access.integration.test.ts`, `oidc-provider.integration.test.ts`, `access.test.tsx` and `sign-in-page.test.tsx`; the tester's `tester-sign-in-page.integration.test.ts` and a new tester file.
- **Behaviour for people:** none visible. There are no real users yet. A tab still running the app from before the update would get the `404` once, and a reload loads the new app.
