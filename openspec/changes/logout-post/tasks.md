Implementation starts only after the owner approves this change and the lead says so. Each group is one commit, with no AI attribution and no real credential. Run with Node 24 (`export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$PATH"`). A separate tester agent writes group 5 from these specs once groups 2 and 3 are merged. A bug the tester finds is an `it.fails("BUG: ...")` test. Archive after `sign-in-page` and `designer-review-5`.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks and deltas, approved by the owner

## 2. Backend

- [x] 2.1 The CSRF rule as one function: the `x-paneloom-csrf` value compared with `sameText` to the session's value, and `Origin` absent or `PUBLIC_URL`. `csrfOk` in `auth/index.ts` and the logout route both call it, and the rule has no second copy. Place it where `oidc.ts` can import it without an import cycle (`auth/index.ts` imports `oidc.ts`).
- [x] 2.2 `auth/oidc.ts`: delete the shared `logout` handler and `app.get("/auth/logout", logout)`.
  - `POST /auth/logout` reads `paneloom_session` and calls `actorOfSession` (any role, `none` included), then applies 2.1. On a pass it answers as today: the cleared cookie and `302` to `/`. Otherwise it answers `403` `{"error":"csrf"}`, and no `Set-Cookie` header is set on that path.
  - No `GET` route: `GET` and `HEAD /auth/logout` get the app's ordinary `404` `{"error":"not_found"}` with no `Set-Cookie`. No special handler.
  - The routes stay registered only in `oidc` mode. Nothing is sent to the provider.
- [x] 2.3 `api/index.ts`: for a cookie session, the `403` `no_access` answer also carries `csrf: who.session.csrf`. A bearer JWT gets none.
- [x] 2.4 The implementer's tests. Update:
  - `access.integration.test.ts`, "logs out by clearing the cookie": sign in, read `csrf` from `GET /api/v1/session`, then POST with the cookie and the header and expect `302`, `Location: /`, the cleared cookie, and `401` afterwards.
  - `access.integration.test.ts`, "answers 404 for the flow in token mode": also `POST /auth/logout`.
  - `oidc-provider.integration.test.ts`, "logs out by clearing the session cookie": send the CSRF value from `GET /api/v1/session`.

  Add, in `access.integration.test.ts`:
  - `GET` and `HEAD` with a session: `404`, no `Set-Cookie`, and the session still `200`;
  - `POST` refused with no cookie, an altered cookie, no header, a wrong header, and a foreign `Origin`: each `403` `csrf` with no `Set-Cookie`, and the session still `200`;
  - `POST` with `Origin: <PUBLIC_URL>`: signs out;
  - a role `none` session: its `no_access` answer has `csrf` and that value signs out;
  - a bearer JWT with no role: the `no_access` answer has no `csrf`.

  Run `pnpm check` and these two integration files only (the Keycloak file in its own job, as usual).

## 3. Frontend

- [ ] 3.1 `api.ts`:
  - `session()` also keeps `csrf` from a `403` `no_access` `ApiError` body when no token is used (the body is already on `ApiError.body`);
  - a new `signOut()` calls `env.fetch("/auth/logout", { method: "POST", headers: { "x-paneloom-csrf": csrf } (only when set), redirect: "manual", credentials: "same-origin" })`, swallows any failure, and then clears `csrf`.
- [ ] 3.2 `App.tsx`: for a cookie session, `onSignOut` awaits `api.signOut()` and then runs `window.location.assign("/")`. Token mode is unchanged. Pass the same cookie sign-out to `NoAccess` as `onSignOut`.
- [ ] 3.3 `screens/NoAccess.tsx`: replace the `LinkButton href="/auth/logout"` with `Button variant="secondary" size="l" className="signin-submit" onClick={onSignOut}` and the label "Sign out". Same look, the role `button`, focus order unchanged. Drop the unused `LinkButton` import if this was its last use there.
- [ ] 3.4 The implementer's tests. Update:
  - `access.test.tsx`, "says there is no access, and offers sign-out": `getByRole("button", { name: "Sign out" })`. A click sends one `POST /auth/logout` with `x-paneloom-csrf` set to the `csrf` of the `no_access` body, and no GET.
  - `sign-in-page.test.tsx`, "No access: ...": the role `button`, the classes `pl-button--secondary` and `pl-button--l`, and no `href`.

  Add: the account menu's Sign out with a cookie session sends one `POST /auth/logout` with the `csrf` of `GET /api/v1/session`, then assigns `/` (stub `window.location.assign`). In `shell.test.tsx`, "sign out clears the token" also asserts that no call went to `/auth/logout`. Run with `A11Y_BROWSER` set if a browser suite is touched.

## 4. Docs

- [ ] 4.1 `docs/api.md`, the "Outside `/api/v1`" paragraph: `POST /auth/logout`, its rule (session cookie, `x-paneloom-csrf`, `Origin`), the `302` and the `403` `{"error":"csrf"}` with nothing cleared, and that `GET /auth/logout` is gone (`404`). The list of `oidc` mode routes names `POST /auth/logout` only, not "`GET` or `POST`". Also the `no_access` answer in the opening paragraph: `csrf` for a cookie session.
- [ ] 4.2 `docs/security.md`, the OIDC paragraph. Sign-out is `POST /auth/logout` only, with the session's CSRF value and the `Origin` rule. A GET or a request from another site signs no one out. Sign-out does not end the session at the provider (no RP-initiated logout). The cookie flags are unchanged.
- [ ] 4.3 `docs/ui.md`: in the sign-in row, the "Account button" item and the CSRF sentence, "Sign out goes to `/auth/logout`" becomes "Sign out sends `POST /auth/logout` with the CSRF value, then loads `/`". The No access "Sign out" is a button.
- [ ] 4.4 `CHANGELOG.md` under Unreleased, a section "Sign-out is POST only (`logout-post`)":
  - **Security:** logout CSRF fixed. `POST /auth/logout` needs the session and its `x-paneloom-csrf` value, a refused request clears nothing, and `GET /auth/logout` is removed (`404`).
  - **Changed:** the `no_access` answer carries `csrf` for a cookie session.

## 5. Tests by the tester (black-box, from these specs)

- [ ] 5.1 HTTP, in a new file `tester-logout-post.integration.test.ts` against the fake issuer: every scenario of `oidc-login` "Sign-out is POST only" except the browser one.
  - The proper POST, with no `Origin` and with `Origin: <PUBLIC_URL>`: `302`, `Location: /`, and the exact cleared cookie, then `401`.
  - `GET` and `HEAD`, with and without the header: `404` (for `GET` the body `{"error":"not_found"}`), no `Set-Cookie`, and the session still `200`.
  - A POST with no header, an empty one, another session's value, a value changed by one character, and a foreign `Origin`: `403` `csrf`, no `Set-Cookie`, and the session still `200` after all of them.
  - A POST with no cookie and with an altered cookie: `403`, no `Set-Cookie`.
  - The role `none` session signing out with the `csrf` of its `no_access` answer; a bearer JWT with no role, with no `csrf`.
  - Token mode: `404` for `GET` and `POST`.
- [ ] 5.2 Browser, cross-site (`A11Y_BROWSER` set, so the suite does not skip). Sign a browser in to the app, then serve an attacker page from a second origin. Use another port on `127.0.0.1`, where the browser sends the `Lax` cookie, and `localhost` versus `127.0.0.1`, where it does not. From that page:
  - an `<img>` of `/auth/logout`;
  - a top-level navigation to it;
  - an auto-submitted POST form, empty and with a field `x-paneloom-csrf`;
  - a `fetch` POST with `credentials: "include"`, with and without the header.

  After each, the app in the same browser is still signed in and `GET /api/v1/session` is `200`.
- [ ] 5.3 Browser, the app. The account menu's Sign out with a cookie session sends exactly one request to `/auth/logout`. It is a `POST` with `x-paneloom-csrf`, the app ends on the sign-in screen, and a reload stays signed out. The No access "Sign out" (the role `button`, secondary, `l`) does the same. Token mode's Sign out makes no request to `/auth/logout`.
- [ ] 5.4 Tester lines that change (left to the tester): in `tester-sign-in-page.integration.test.ts`, "the screen: 'No access', ... a secondary 'Sign out' that goes to /auth/logout ...". It waits for any request to `/auth/logout` and should require the `POST` with the header.

## 6. Checks

- [ ] 6.1 `pnpm check` is green. `grep -rn '"/auth/logout"' packages/frontend/src` shows only the `fetch` in `api.ts`. No `href` to `/auth/logout` remains.
