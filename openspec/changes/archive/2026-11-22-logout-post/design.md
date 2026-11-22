## Context

Written on `main` (0f49cf81) from the code as it is.

| Item | Code today | This change |
| --- | --- | --- |
| Logout routes | `auth/oidc.ts`, end of `register`: one `logout` handler on `app.get("/auth/logout")` and `app.post("/auth/logout")`. It reads nothing from the request, sets `paneloom_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax` (plus `Secure` under https) and answers `302` to `/` | `POST` only, behind the CSRF rule; the `GET` route is removed (ordinary `404`) |
| Provider logout | none: the discovery reads `authorization_endpoint`, `token_endpoint` and `jwks_uri` only; `end_session_endpoint` is not read and nothing is sent to the provider at sign-out | unchanged (decision 5) |
| CSRF rule | `csrfOk` in `auth/index.ts`: for a cookie session and `POST`, `PUT`, `PATCH`, `DELETE`, the `x-paneloom-csrf` header must equal `actor.session.csrf` (constant-time `sameText`), and `Origin` must be absent or `PUBLIC_URL`. The value is `hmac(csrfKey, sid)` (`actorOfSession`), so it is tied to one session and is never stored. `api/index.ts` answers `403` `{"error":"csrf"}` | the same rule guards `POST /auth/logout` |
| Where the app gets the value | `GET /api/v1/session` returns `csrf` for a cookie session; `api.ts` keeps it in memory (`let csrf`) and sends it on every non-GET call under `/api/v1` | also read from the `403` `no_access` answer |
| Account menu Sign out | `App.tsx` `onSignOut`: a cookie session runs `window.location.assign("/auth/logout")` (a GET); token mode runs `signOut()` (removes `paneloom.token` from `sessionStorage`, back to the sign-in screen, no request) | a cookie session sends `fetch` POST, then loads `/`; token mode unchanged |
| No access Sign out | `screens/NoAccess.tsx`: `LinkButton href="/auth/logout"` (an `<a>`, a GET) | a `Button` with the same classes that runs the same sign-out |
| `no_access` answer | `api/index.ts` hook: `403` `{"error":"no_access","actor":{"label":...}}`, before the CSRF check | adds `csrf` for a cookie session |
| Token mode | `/auth/login`, `/auth/callback` and `/auth/logout` are not registered: `404` | unchanged, for both methods |

## Decisions

1. **`POST /auth/logout` uses the API's CSRF rule, unchanged.** Sign-out happens only when all of these hold:
   - the request carries the `paneloom_session` cookie, and `actorOfSession` accepts it: sealed by this service, not expired, with a `sid`;
   - `x-paneloom-csrf` equals that session's CSRF value, compared in constant time;
   - `Origin` is absent or exactly `PUBLIC_URL`.

   The session may have any role, `none` included: sign-out is not a role check. If any condition fails, the answer is `403` `{"error":"csrf"}` with no `Set-Cookie` at all, so a refused request clears nothing. A good request answers as today: `302`, `Location: /`, the session cookie cleared.

   Why this rule:
   - It is the CSRF design that already exists: one rule, one place. The implementer moves the header and `Origin` comparison into one function that `csrfOk` and the logout route both call. The rule is not copied. `auth/index.ts` imports `oidc.ts`, so the shared function lives where both can import it without a cycle. The implementer picks the module.
   - The custom header cannot be sent cross-site. An `<img>`, a link, a `<form>` and a navigation cannot set it. A cross-origin `fetch` that sets it needs a CORS preflight, and the service answers none (it has no CORS support). So the header alone already stops a cross-site request. The `Origin` comparison is the second layer the API already has.
   - A valid session is required, not only a matching header. The old route failed because the clearing `Set-Cookie` works without any request cookie. Requiring the session means a request with no cookie, or with a forged or expired one, clears nothing. A session that has already expired is gone from the browser anyway (its `Max-Age` is `SESSION_TTL`).

   No `Sec-Fetch-Site` rule: see "Not in this change".

   Not added: a rate limit, an audit row or a log line for sign-out. None exist today, and the change does not need them.

2. **The `GET /auth/logout` route is removed.** The owner decided this on approval of #491: there are no real users yet, so no old caller needs a softer answer. Only `app.post("/auth/logout")` stays registered. `GET` and `HEAD` then reach the app's ordinary not-found handler (`app.ts`, `setNotFoundHandler`): `404` `{"error":"not_found"}`, with no `Set-Cookie` and no special handler.
   - Fastify does not answer `405` on its own for a path that has another method, and `HEAD` exists only for a registered `GET`.
   - Other methods (`PUT`, `DELETE`, ...) give the same `404`, as today.
   - Why not a redirect to `/`: it would look like a sign-out that silently did not happen.
   - Why not a `405`: it would be a handler kept only for callers that do not exist.

3. **The app signs out with `fetch`, not a form.** `api.ts` gets `signOut()`. It calls `fetch("/auth/logout", { method: "POST", headers: { "x-paneloom-csrf": csrf }, redirect: "manual", credentials: "same-origin" })` with the in-memory value and no body, then forgets the value. Then the caller runs `window.location.assign("/")`. `redirect: "manual"` stops `fetch` from loading `/` in the background; the browser still applies the `Set-Cookie` of the `302`. Whatever the answer, including a network failure, the app then loads `/`. That load shows the sign-in screen when the session was cleared, or the app again when it was not. The answer to a refused sign-out is never shown as a page.

   Why not a `<form method="post">`:
   - The server accepts the CSRF value only as a header.
   - The app keeps the value out of the DOM (`docs/ui.md`: "The access token, the CSRF value ... are never written to the DOM").
   - A form would need the value in a hidden input, and the server would need a second way to read it.

   Look and text: the account menu's `MenuItem onSelect={onSignOut}` "Sign out" does not change. On the No access screen the `LinkButton` (an `<a>`) becomes the frontend `Button` (`variant="secondary"`, `size="l"`, `className="signin-submit"`, a native `type="button"`), with the label "Sign out". `LinkButton` is the same `pl-button pl-button--secondary pl-button--l pl-t-control` classes on an anchor, plus `btn-link-anchor`, which only resets anchor styling. So the look is the same. The `sign-in-page` spec already calls it "a button". Its accessible role changes from `link` to `button`, which is right for an action that changes state. The focus order stays "Sign out" alone.

   Token mode does not change. `signOut()` in `App.tsx` removes `paneloom.token` from `sessionStorage` and shows the sign-in screen. It makes no request: there is no server state for a token. A bearer JWT in `oidc` mode is held the same way as a token, and the same applies.

4. **The No access screen gets its CSRF value from the `no_access` answer.** A cookie session with the role `none` gets `403` `no_access` on every route under `/api/v1`, `GET /session` included. That check runs before the CSRF check, so the app never learns the value. For a cookie session the `no_access` answer now also carries `"csrf": "<value>"`, the same value `GET /api/v1/session` gives every other role. A bearer JWT gets no `csrf`.
   - The value is the session's own, from `actorOfSession`.
   - Only the page of the app's origin can read it. The service sends no CORS headers, so another origin cannot read the answer.
   - It authorises nothing for a `none` session except sign-out, because every `/api/v1` route answers `no_access` before the CSRF check.

   `api.session()` keeps the value from that answer, as it does from a `200`. `App.tsx` passes the same sign-out to `NoAccess` as the account menu uses.

5. **No RP-initiated logout, as today.** The service never reads `end_session_endpoint` and sends nothing to the provider. Sign-out ends the Paneloom session only. The provider's session stays, so the next "Sign in with <provider>" may go through without a password prompt. That is today's behaviour, and `docs/security.md` already says a session cannot be ended on the server before it expires. See "Not in this change".

6. **No change to the cookie flags.** The session cookie stays `HttpOnly; SameSite=Lax; Path=/; Max-Age=SESSION_TTL`, plus `Secure` under an `https` `PUBLIC_URL`. The login cookie stays as it is.
   - The fix does not rely on `SameSite`. The old attack needed no cookie, and the new check needs a header no other site can send.
   - `SameSite=Strict` would not have stopped the old attack, and it is not needed against the new one.
   - The cleared cookie keeps the same `Path=/`, `HttpOnly`, `SameSite=Lax` and `Secure`, so the browser replaces the same cookie.

## Not in this change

The owner decided these on approval of #491.

- **No `Sec-Fetch-Site` rule for now.** The CSRF header is enough while the service has no CORS: no other site can send it. A second rule would also differ from the API's. Revisit if CORS support or embedding the app on other sites appears, and then for the API and sign-out together.
- **Sign-out at the provider (RP-initiated logout) comes later as its own change.** It will be an opt-in setting, off by default. That change decides `id_token_hint` (the service does not keep the ID token today), `post_logout_redirect_uri` and what happens with providers that have no `end_session_endpoint`.

## Tests that expect the old behaviour

The implementer's (they update them in groups 2 and 3):

- `packages/backend/test/access.integration.test.ts`, "logs out by clearing the cookie": a `POST` with no cookie and no header, expecting `302` and a cleared cookie. It now needs a signed-in session and its CSRF value. The same request without them becomes the refused case.
- `packages/backend/test/access.integration.test.ts`, "answers 404 for the flow in token mode": GETs `/auth/logout` only. Add the `POST`.
- `packages/backend/test/oidc-provider.integration.test.ts`, "logs out by clearing the session cookie" (the Keycloak job): a `POST` with the cookie and no header. It now sends the CSRF value from `GET /api/v1/session`.
- `packages/frontend/test/access.test.tsx`, "says there is no access, and offers sign-out": `getByRole("link", { name: "Sign out" })` with `href` `/auth/logout`.
- `packages/frontend/test/sign-in-page.test.tsx`, "No access: the line, a secondary Sign out of size l, ...": `getByRole("link")` and the `href`.
- `packages/frontend/test/shell.test.tsx`, "sign out clears the token" (token mode): still right. It gains a check that no request went to `/auth/logout`.

The tester's (left to the tester, group 5):

- `packages/backend/test/tester-sign-in-page.integration.test.ts`, "the screen: 'No access', the line, a secondary 'Sign out' that goes to /auth/logout, ...": it waits for any request to `/auth/logout`. It should now require a `POST` that carries `x-paneloom-csrf`, and a "Sign out" with the role `button`.
- `packages/backend/test/tester-chat-nav-ui.integration.test.ts`, the account menu test: it checks the items only, and none of it changes.

## Risks

| Risk | Answer |
| --- | --- |
| A tab with the old app sends GET and shows the `404` JSON | There are no real users yet; a reload loads the new app |
| Two tabs: the person signs in again in tab B, then signs out in tab A with the old CSRF value | Tab A's value belongs to the old `sid`: `403`, nothing cleared. Tab A then loads `/`, gets the new value, and its next sign-out works. Accepted |
| `fetch` with `redirect: "manual"` and the `Set-Cookie` of the `302` | Browsers store cookies from a redirect answer in this mode. The tester's browser test proves the end state: the next load shows the sign-in screen |
