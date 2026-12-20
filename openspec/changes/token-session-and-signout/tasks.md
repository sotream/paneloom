## 1. Implementer tasks

Implement after `security-hardening` has merged (cookie names, L5 token expiry). Order: 1.1, then 1.2, then 1.3 and 1.4 (either order), then 1.5. One commit per group. Do not edit `tester-*` files. Run `pnpm -r typecheck` (vitest does not typecheck). Report a failing `tester-*` file to the owner instead of editing it.

### 1.1 Backend: endpoint and session

- [x] 1.1.1 `packages/backend/migrations/0031_token_sessions.sql`: `ALTER TABLE sessions ADD COLUMN actor_kind text NOT NULL DEFAULT 'user'`. Update every test that pins the migration list or the last number (search for `0030_sessions`).
- [x] 1.1.2 `packages/backend/src/auth/`: a small token-session module beside `oidc.ts`, reusing `pgSessionStore` (add `actor_kind` to `insert`, and a read that returns `person_id` and `actor_kind`), the seal and cookie helpers of `seal.ts`, `SESSION_COOKIE` and `csrfMatches`. The cookie holds `{ sid, kind, exp }` and, for `static`, `sf` (HMAC of `AUTH_TOKEN` under a key derived from `SECRET_KEY` with its own context string). Do not copy `oidc.ts`; move what both need into shared functions.
- [x] 1.1.3 `POST /auth/token-login` in `auth/routes.ts` (token mode only, `404` in `oidc`): JSON body `{ token }` of at most 1 KB, `415` for form and text bodies, the `Origin` rule (design decision 2), the `limits.authFailures` check before any comparison, `AUTH_TOKEN` by `sameSecret`, API token by hash (factor a lookup out of `findTokenActor` that also returns the expiry). `204` and the cookie; `401` `unauthorized` with no cookie for every failure. Never log the body.
- [x] 1.1.4 `auth/index.ts`: `authenticate` reads the session cookie in token mode too (kind `static`: compare `sf`; kind `token`: read `api_tokens` by id with the rule of `findTokenActor`, including the once-a-minute `last_used_at`; a dead token or a mismatch deletes the row and returns no actor). A row kind that does not fit the mode is refused. `presentsCredential` counts the cookie in token mode.
- [x] 1.1.5 `csrfMatches` (`auth/oidc.ts`): when `PUBLIC_URL` is unset, `Origin` is accepted when its host equals the `Host` header. Pass the same rule to the login route.
- [x] 1.1.6 `/auth/logout` registered in token mode as well (same handler: CSRF, delete the row first, clear the cookie, `302 /`; no RP-initiated sign-out); `GET` and `HEAD` stay `404`.
- [x] 1.1.7 `packages/backend/src/config.ts`: `SESSION_TTL` is valid in `token` mode (take it out of the OIDC-only list), same bounds and default.
- [x] 1.1.8 Update the tests that pin what changes: the `404` of `/auth/logout` in token mode, `SESSION_TTL` refused in token mode, `test/auth.test.ts`, `test/tester-logout-post.integration.test.ts` (read only; report), the migration pins. Add `docs/api.md` entries for `POST /auth/token-login` and the token-mode `/auth/logout`.

### 1.2 Frontend: sign-in and no stored token

- [x] 1.2.1 `packages/frontend/src/api.ts`: add `tokenLogin(token)` (`POST /auth/token-login`, JSON, `credentials: "same-origin"`); remove the token from `request` (no `Authorization`), `session(token)` and the `TOKEN_KEY` read. The `storage` prop of `App` is only used to remove the legacy key.
- [x] 1.2.2 `packages/frontend/src/App.tsx`: at start remove `paneloom.token` from `sessionStorage` and never read it; `phase` no longer starts `in` from storage; discovery asks `/auth/config` and `GET /session` with the cookie in both modes. `onSubmit` posts the token, then reads `GET /session` for the actor and the CSRF value. `401` keeps the field error; a network failure keeps the Notice; any other answer keeps "Something went wrong. Try again.". Copy of the sign-in screen is unchanged.
- [x] 1.2.3 `withToken` (the account menu line "Signed in with an access token") now follows the auth mode (token), not the absence of a cookie session. Remove the dead non-cookie sign-out path (`signOut` that only cleared storage).
- [x] 1.2.4 Update the frontend tests that read or write `paneloom.token`, send `Bearer` from the page, or expect no request on sign-out (`app-shell` and `app-navigation` scenarios).

### 1.3 Frontend: sign-out failure notice

- [x] 1.3.1 `api.signOut()` returns success, an `endSession` address, or a failure. Success is an opaque redirect (`res.type === "opaqueredirect"`, the `302` with `redirect: "manual"`) or `200` with an http(s) `endSession`. `401` and `403` also count as signed out (load `/`). Everything else, and a thrown error, is a failure. Keep the CSRF value until a success (today it is dropped before the request). Ignore a second call while one is in flight.
- [x] 1.3.2 `App.tsx` (`endCookieSession`): on success `window.location.assign(address ?? "/")`; on failure do not navigate and set a state `signOutFailed`. Show the existing `Notice` of `tone="error"` with the text "Sign-out did not complete. Try again." under the top bar above the screen on the shell, and in the card above the heading on the No access screen. Clear it when Sign out is pressed again and when the hash changes. Keep one exported constant for the text.
- [x] 1.3.3 Update the tests of `signOut` that expect a swallowed failure; add failure cases (`500`, `403`, network error) for the menu and for the No access screen.

### 1.4 Docs and release note

- [x] 1.4.1 `docs/security.md`: token mode now has a server session (HttpOnly cookie, `sessions` row, CSRF value, revoke of an API token ends its sessions at the next request, rotating `AUTH_TOKEN` ends static sessions), the browser stores no token, sign-in is throttled by the failure window, `PUBLIC_URL` should be the `https` address so the cookie is `Secure`; sign-out failure is shown and the session stays valid. `docs/threat-model.md` line 89 (the `sessionStorage` bullet) is replaced.
- [x] 1.4.2 `docs/configuration.md`: `SESSION_TTL` applies to both modes; `AUTH_MODE` row. `docs/ui.md` line 11 (the token lives in `sessionStorage`) and the sign-out text.
- [x] 1.4.3 `CHANGELOG.md`, under the unreleased heading: everyone signed in with a token signs in once after the upgrade (the browser no longer keeps the token; the old `paneloom.token` value is removed), and a failed sign-out now says so.

### 1.5 Close

- [ ] 1.5.1 At archive, check that the MODIFIED requirements replaced the old sentences (`app-shell` "Sign-in and session", `app-navigation` "Account menu", `sign-in-page`, `roles`, `oidc-login`) and that `docs/spec.md` has no sentence about a token kept in the browser.

## 2. Black-box tester tasks

A separate tester writes these from the delta specs only, without reading the implementation. New files `tester-*` in `packages/backend/test/` (HTTP) and in the frontend and browser suites (`A11Y_BROWSER` set, which skips silently otherwise); no edit to an existing `tester-*` file.

- [ ] 2.1 `tester-token-session.integration.test.ts`: every scenario of `token-session`: login `204` and cookie flags, `401` for wrong, revoked and expired tokens with one body, `415` and `403` cross-site, `404` in `oidc` mode, `429` after the failure limit and the shared budget with `/api/v1`, no-`PUBLIC_URL` `Origin` rule, CSRF on a cookie write, bearer unchanged, revoke and role change take effect at the next request, `Max-Age` and the token-expiry cap, `AUTH_TOKEN` rotation, same actor as bearer.
- [ ] 2.2 `tester-token-logout.integration.test.ts`: `POST /auth/logout` in token mode (`302`, cookie cleared, row gone), `GET` and `HEAD` `404`, refused `POST` keeps the session, a failed delete answers `5xx` with no `Set-Cookie` and the cookie still works.
- [ ] 2.3 Browser (`A11Y_BROWSER`): token sign-in with a real server; after it `sessionStorage` and `localStorage` hold no part of the token, no request after the login carries `Authorization`, a reload stays signed in; a leftover `paneloom.token` is removed and shows the sign-in screen; wrong token, unreachable server and `429` texts.
- [ ] 2.4 Browser (`A11Y_BROWSER`): sign-out failure. With the route made to answer `500` and a network error (and `401`/`403` loading `/` with no Notice): the app stays on the screen (account menu and No access screen), the Notice "Sign-out did not complete. Try again." has `role="alert"` and the right position, Sign out still works, a retry that answers `302` loads `/` and shows the sign-in screen; the Notice clears on another screen. Success loads `/` with no Notice.
- [ ] 2.5 Run the existing tester suites for sign-in and logout (`tester-logout-post`, `tester-sign-in-page`, `tester-rp-logout`) and report any that fail because they pin token-mode behaviour the specs changed; do not edit them.
