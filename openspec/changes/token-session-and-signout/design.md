## Context

Read first: `docs/spec.md`, `docs/security.md` ("Stale sessions"), archived `security-before-public` (the `sessions` table, `pgSessionStore`, session re-check on every cookie request), `openspec/specs/oidc-login` ("Session cookie and CSRF", "Sign-out is POST only"), `auth-modes`, `api-tokens`, `app-shell` ("Sign-in and session"), `app-navigation` ("Account menu"), `sign-in-page`.

What the code does today:

- **Token mode.** `App.tsx` posts the typed token as `Authorization: Bearer` to `GET /api/v1/session`, and on `200` writes it to `sessionStorage` (`paneloom.token`). Every later call sends it. Sign out removes it and makes no request. `/auth/logout` answers `404` in this mode.
- **OIDC mode.** `OidcRuntime` seals a cookie (`paneloom_session`, `__Host-paneloom_session` under https after `security-hardening`; key from `SECRET_KEY`), writes a `sessions` row, and `actorOfSession` checks the row at every request. `csrfMatches` is the one CSRF rule. `POST /auth/logout` deletes the row, clears the cookie and answers `302 /` (or `200 { endSession }` when RP-initiated sign-out is on).
- **Throttling.** `limits.authFailures` (`RATE_LIMIT_AUTH_FAILURES`, default 10 per window, per address /64) counts failed credentials in the `/api/v1` `onRequest` hook and refuses with `429` before comparing.
- **Sign-out in the app.** `api.signOut()` swallows every failure and `App.tsx` then calls `window.location.assign("/")`.

## Builds on security-hardening

This change is implemented after `security-hardening` (#1174) and builds on it. The session cookie name follows its rule "Cookie names under https" (L9): `__Host-paneloom_session` under an `https` `PUBLIC_URL`, `paneloom_session` under `http`, in token mode too; this change says "the session cookie" and fixes no name. The token session reads only the name of its mode, so under https a planted `paneloom_session` is ignored. The MODIFIED `oidc-login` requirements here keep that rule: sign-out clears the cookie of its mode, and the login cookie (`__Secure-paneloom_login`) is untouched because token mode has none. API tokens follow its L5: a token made without `expiresInDays` expires in 90 days, `neverExpires: true` has `expiresAt` `null`; the session expiry below is `SESSION_TTL` or the token's `expires_at`, whichever is earlier, so a never-expiring token or `AUTH_TOKEN` is capped by `SESSION_TTL` alone and a 90-day token by its own date.

## Decisions

### 1. Endpoint: `POST /auth/token-login`, body `{ "token": "<value>" }`

Decision: one route in `token` mode only (`404` in `oidc` mode, like `/auth/login` in token mode). `Content-Type: application/json`, body `{ "token": string }`, at most 1 KB. The server cuts nothing (the page already trims). Success is `204` with `Set-Cookie: paneloom_session=...` (`HttpOnly; SameSite=Lax; Path=/`, `Secure` under an `https` `PUBLIC_URL`, `Max-Age` = the session's life) and no body. Failure is `401` `{"error":"unauthorized"}` with no cookie, the same for every cause (unknown, revoked, expired, wrong). The token is never in a URL, a log, a response or an error.

The check accepts what a bearer accepts in token mode: `AUTH_TOKEN` (constant time) and an API token (`pnl_`, role and expiry read from `api_tokens`). The path sits under `/auth` with the other sign-in routes and outside `/api/v1`, so it is listed in `docs/api.md` apart from the API.

Why: a form field becomes a single JSON body, no secret in the address, and the app already has a `POST` helper. `204` leaves nothing to leak; the app then calls `GET /api/v1/session` (cookie only) for the actor and the CSRF value, as it does after an OIDC return.

Rejected: `POST /auth/login` (the name belongs to the OIDC redirect, which is `GET` in the other mode, and one path with two meanings confuses the docs); putting the token in the `Authorization` header of the login call (it then looks like any API call and is easy to log); a form post (needs a redirect and a page, and `415` already refuses form bodies on `/auth`).

### 2. Cross-site rule for the login call

Decision: the call is refused with `403` `{"error":"csrf"}` when `Origin` is present and is not the app's origin, and with `415` `{"error":"bad_request"}` for a form or `text/plain` body (the rule `/auth/logout` already has). The app's origin is `PUBLIC_URL`; when `PUBLIC_URL` is unset (it is optional in token mode) it is the origin whose host equals the request's `Host` header, which the `421` check has already restricted to loopback names. The shared `csrfMatches` takes this rule too, so the API and sign-out work in a token install without `PUBLIC_URL` (today an `Origin` header there would never match).

Why: a login call has no session yet, so no CSRF value exists. An attacker page that posts its own token would sign the victim in as the attacker (login CSRF); the `Origin` rule and the JSON body stop a page on another origin.

Rejected: a CSRF value before sign-in (a new route and a cookie for nothing); no check (login CSRF stays open).

### 3. Throttling: the existing failed-credential window

Decision: the route reads `limits.authFailures` for the caller's address before it compares anything. At or over the limit the answer is `429` `{"error":"rate_limited"}` with `retry-after`, the same metric `auth_failures`, and no comparison. A failed token adds one count. A success adds none. The address, the window and the limit are the ones `/api/v1` uses, so a person who fails here and then fails with a bad bearer shares one budget.

Why: one counter per address is what the audit asked for; a second window would double a guesser's budget.

Rejected: a separate window (the extra budget); counting successes (locks out an office that signs in many times).

### 4. What a session records

Decision: `sessions` gets `actor_kind text NOT NULL DEFAULT 'user'` (migration `0031_token_sessions.sql`). A token session row is `(sid, person_id = the actor id, actor_kind)` with `actor_kind` `static` (`person_id` `static`) or `token` (`person_id` the `api_tokens.id`). The sealed cookie holds only `{ sid, kind, exp }` and, for `static`, `sf`: an HMAC (key derived from `SECRET_KEY` with its own context string) of `AUTH_TOKEN`. At every cookie request the server reads the row, then:

- `static`: the actor is `STATIC_ACTOR` when `sf` equals the HMAC of the current `AUTH_TOKEN`; otherwise the row is deleted and the answer is `401`. A changed `AUTH_TOKEN` ends its sessions at the next request.
- `token`: the actor is read from `api_tokens` by id with the rule of `findTokenActor` (role from the store, `last_used_at` at most once a minute). A token that is revoked, expired or gone deletes the row and answers `401` at that request. The role is the token's live role, never a copy.
- A row of kind `user` in token mode, or `static`/`token` in `oidc` mode, is refused (`401`), so a mode change never revives a cookie.

The actor is exactly the actor a bearer of the same token would be (`kind`, `id`, `label`, `role`, `expiresAt`), plus `session.csrf`. So audit rows, `created_by` stamps, minting limits ("Minting limits" in `api-tokens`) and rate-limit keys do not change. No `people` row is written.

Why: the token's lifetime rules stay in one place (`api_tokens`), and a revoked token cannot outlive its revoke by `SESSION_TTL`. The fingerprint stops a rotated `AUTH_TOKEN` from leaving signed-in browsers behind, which `sessionStorage` did by accident (the next call failed).

Rejected: storing the token or its hash in the row or cookie (a second copy of a secret); copying the role into the cookie (stale for a day); one `static` kind with no fingerprint (a rotation would not end sessions).

### 5. Session life: `SESSION_TTL`, capped by the token's expiry

Decision: `expires_at` is `now()` plus `SESSION_TTL` (default 28800, 300 to 86400, as in `oidc-login`), or the token's own `expires_at` when that is earlier. `SESSION_TTL` is valid in `token` mode now (today `config.ts` treats it as OIDC-only and refuses it). The cookie's `Max-Age` equals the session's life.

Why: the same knob and the same bound, and a person is never signed in past the token they typed.

Rejected: a second setting for token sessions; a longer life for the break-glass `AUTH_TOKEN`.

### 6. Migration for people already signed in

Decision: none automatic. After the upgrade the app starts without the stored token and shows the sign-in screen once; the leftover key `paneloom.token` is removed from `sessionStorage` at start and never read. The person types the token again, as at any first sign-in. `CHANGELOG.md` and `docs/security.md` say so.

Why: reading an old value to convert it would keep code that reads `sessionStorage` for the token, which is what the issue removes. `sessionStorage` is per tab, so most tabs are gone by the upgrade anyway.

Rejected: converting the stored token on first load (a permanent legacy read path for a one-time event).

### 7. Bearer clients and the browser

Decision: `Authorization: Bearer` works exactly as before in both modes and carries no CSRF rule. When a request has a session cookie, the cookie decides and a bad cookie is `401` with no fall-through (the existing "one kind decides" rule). The browser app sends no `Authorization` header in token mode. `presentsCredential` counts the cookie in token mode, so a bad cookie counts against the failure window.

Why: scripts must not change. One kind per request keeps the audit simple.

### 8. Sign-in screen copy

Decision: unchanged. Heading "Sign in", subtitle "Use the access token your admin gave you.", field "Access token", button "Sign in", footer "Self-hosted? The token is AUTH_TOKEN in your server settings.", "That token was not accepted." on `401`, the Notice "The server could not be reached. Try again in a moment." on a network error, "Something went wrong. Try again." for any other answer (including `429`: no new text). The account menu line "Signed in with an access token" stays in token mode (it is still true). What changes: the call behind the button and what is kept afterwards.

### 9. Sign-out and its failure (#1165)

Decision: sign-out is `POST /auth/logout` in both modes, sent with `redirect: "manual"` and the session's CSRF value. The app counts these as success and nothing else:

- an opaque redirect (the `302` to `/`, which `fetch` with `redirect: "manual"` reports as `type "opaqueredirect"`), then the app loads `/`;
- `200` with `{ "endSession": <http(s) URL> }` (RP-initiated sign-out, `rp-logout-setting`), then the app goes to that address as today.

`401` and `403` also count as signed out (owner decision): the app loads `/`. Any other answer (`5xx`, other `4xx`, a `200` without a usable `endSession`) and any network error is a failure. On failure the app does not load `/`, stays on the current screen, and shows the error `Notice` "Sign-out did not complete. Try again." (the design system `Notice`, `tone="error"`, `role="alert"`, as the chat panel, Settings and the sign-in screen use for their errors). On the shell it sits directly under the top bar above the screen's content, in the content width; on the No access screen it sits in the card in the Notice position above the heading. It clears when the person presses Sign out again, and when they go to another screen. Sign out stays available and works again: the CSRF value is kept until the sign-out succeeds (today `api.signOut()` drops it before the request). A second press while a request is in flight sends nothing. After a success the app clears its own state as today.

Why: the server keeps the session on purpose when the delete fails; saying so is the whole fix. No toast exists in the app, and `Notice` is its inline error pattern.

Rejected: a toast (not in the app, and it vanishes); a dialog with a Retry button (heavier than the menu item the person already has); loading `/` anyway and showing the notice there (the person would see a signed-in app and a stale message); treating `401` as a failure (decided the other way by the owner, see below; a `401` here means the server did not accept the cookie, and the `403 csrf` the endpoint sends for that is also a failure; either way any other call that gets `401` already ends the session in the UI, so the person is not stuck).

## Risks

- Everyone signed in with a token signs in once after the upgrade. Said in the CHANGELOG and docs.
- A cookie request in token mode now reads the `sessions` row and, for a token session, `api_tokens`: two indexed reads, the cost bearer API tokens already have.
- Without `PUBLIC_URL` and behind TLS the cookie is not `Secure`. Documented: set `PUBLIC_URL` to the `https` address (it already gates `Secure` in `oidc` mode).
- A sign-out answered `401` or `403` (the cookie is no longer accepted) counts as signed out, so the person is never stuck.
- Login CSRF depends on `Origin`. A browser that sends no `Origin` on a same-site `POST` is rare and the call then also needs the token.

## Open points for the owner

1. **`AUTH_TOKEN` rotation ends token sessions** (recommended: yes, through the fingerprint). Alternative: leave them until `SESSION_TTL`.
2. **A `403 csrf` or `401` on sign-out is a failure and shows the notice** (recommended, as "any 4xx" says). Alternative: treat `401` as signed out.
3. **Sessions of `static` kind have no per-person id.** One SQL (`DELETE FROM sessions WHERE person_id = 'static'`) ends them all; there is no way to end one of them. Recommended: accept.

## Owner decision (19 Dec)

1. Changing `AUTH_TOKEN` ends token sessions (the `sf` fingerprint), as written.
2. A sign-out answered `401` or `403` counts as already signed out: the app loads `/` (the sign-in screen) as on success. The Notice "Sign-out did not complete. Try again." shows only for `5xx`, any other unexpected answer and a network error.
3. Static-token sessions can only be ended all together (`DELETE FROM sessions WHERE person_id = 'static'`); accepted.
