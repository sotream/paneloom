# token-session Specification

## Purpose
TBD - created by archiving change token-session-and-signout. Update Purpose after archive.

## Requirements

### Requirement: Token sign-in starts a server session

In `token` mode `POST /auth/token-login` (JSON `{ "token": "<value>" }`, at most 1 KB, no credential) SHALL accept `AUTH_TOKEN` or an active API token and answer `204` with the session cookie of `oidc-login` (name by "Cookie names under https"; `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` the session's life). Any other token SHALL be `401` `{"error":"unauthorized"}`, no cookie, one body for every cause. In `oidc` mode it SHALL be `404`.

#### Scenario: A good token

- **WHEN** `POST /auth/token-login` is sent with `{"token":"<AUTH_TOKEN>"}`
- **THEN** the answer is `204` with the cookie, and `GET /api/v1/session` with the cookie answers `200` with `csrf`

#### Scenario: A bad token

- **WHEN** the body holds a wrong token, a revoked API token and an expired API token
- **THEN** each answer is `401` `{"error":"unauthorized"}` with no `Set-Cookie`

#### Scenario: OIDC mode

- **WHEN** the service runs in `oidc` mode and the route is called
- **THEN** the answer is `404`

### Requirement: The login call is not cross-site

`POST /auth/token-login` SHALL answer `415` `{"error":"bad_request"}` to a body of `application/x-www-form-urlencoded`, `multipart/form-data` or `text/plain`, and `403` `{"error":"csrf"}` when `Origin` is present and is not the app's origin. The app's origin is `PUBLIC_URL`'s; when `PUBLIC_URL` is unset it is the origin whose host equals the `Host` header. The rule `csrfMatches` of the API and of sign-out SHALL use the same definition.

#### Scenario: A foreign page

- **WHEN** the call carries `Origin: https://evil.example`, and again a form body
- **THEN** the answers are `403` `csrf` and `415`, with no cookie and no token comparison

#### Scenario: No PUBLIC_URL

- **GIVEN** `PUBLIC_URL` is unset and the request has `Host: localhost:3000` and `Origin: http://localhost:3000`
- **THEN** the login call and a later cookie `POST` with the CSRF value are accepted

### Requirement: Failed logins share the failure window

Before it compares a token, the route SHALL check `limits.authFailures` for the caller's address (the window of `/api/v1`) and, at or over the limit, answer `429` `{"error":"rate_limited"}` with `retry-after`, count the refusal as `auth_failures`, and compare nothing. A failed token SHALL add one count; a success SHALL add none.

#### Scenario: Guessing is stopped

- **GIVEN** `RATE_LIMIT_AUTH_FAILURES=3`
- **WHEN** four wrong tokens are sent from one address, then the right one
- **THEN** the first three are `401`, the fourth and the fifth are `429` with `retry-after`

#### Scenario: One budget

- **WHEN** three wrong bearer tokens fail on `/api/v1` and then the login is called from the same address
- **THEN** the answer is `429`

### Requirement: A token session is a row that follows its token

A token sign-in SHALL insert a `sessions` row (`person_id` the actor id, `actor_kind` `static` or `token`) that expires at `SESSION_TTL` or at the token's expiry, whichever is earlier. The cookie SHALL hold no token. Each cookie request SHALL act as the actor the same token would be as a bearer (same `kind`, `id`, `label`, `expiresAt`), plus the CSRF value.

#### Scenario: Token expires before the session

- **GIVEN** an API token that expires in 600 seconds and `SESSION_TTL=28800`
- **WHEN** it signs in
- **THEN** the row expires in 600 seconds at most and `Max-Age` is not above 600

### Requirement: A token session ends with its token

A revoked, expired or deleted API token SHALL end its sessions at the next cookie request: the row is deleted and the answer is `401`. The role SHALL be read from `api_tokens` at each request. A changed `AUTH_TOKEN` SHALL end the `static` sessions, and a row whose kind does not fit the mode SHALL be refused with `401`.

#### Scenario: Revoke ends the session

- **GIVEN** a session started with an API token
- **WHEN** an admin revokes the token and the cookie is sent next
- **THEN** the answer is `401` and the row is gone

#### Scenario: Role is live

- **GIVEN** a session started with an `editor` API token
- **WHEN** the role of the token is lowered to `viewer` and a write is sent with the cookie
- **THEN** the answer is `403` `forbidden`

#### Scenario: AUTH_TOKEN rotated

- **GIVEN** a static session and a restart with another `AUTH_TOKEN`
- **WHEN** the old cookie is sent
- **THEN** the answer is `401`

#### Scenario: Same actor as a bearer

- **WHEN** the same API token creates a dashboard once as bearer and once with the session cookie and the CSRF header
- **THEN** both are recorded for the same actor id and kind

### Requirement: Session settings in token mode

`SESSION_TTL` SHALL be valid in `token` mode with the bounds and default of `oidc-login` ("The session lifetime bounds the role"). A cookie request that changes state SHALL carry `x-paneloom-csrf` as in `oidc-login` ("Session cookie and CSRF"). A request with a session cookie SHALL be decided by the cookie alone, a bad cookie SHALL be `401` and count in the failure window, and `Authorization: Bearer` without a cookie SHALL work as before and need no CSRF value.

#### Scenario: SESSION_TTL in token mode

- **WHEN** `serve` starts in `token` mode with `SESSION_TTL=600`
- **THEN** it starts, and a token sign-in has `Max-Age=600`

#### Scenario: A dead cookie is cleared

- **WHEN** a request carries a session cookie the server no longer accepts (row gone, token revoked, `AUTH_TOKEN` changed, altered)
- **THEN** the `401` also clears the cookie (`Max-Age=0`, the Secure rule of sign-out) and counts one failure; the next request without it counts none, and a `403` `csrf` clears nothing

#### Scenario: Bearer unchanged

- **WHEN** a script sends `Authorization: Bearer <API token>` with a `DELETE`, no cookie and no CSRF header
- **THEN** the role check decides, as before

#### Scenario: CSRF on a cookie write

- **WHEN** a token session sends a `DELETE` with no `x-paneloom-csrf`
- **THEN** the answer is `403` `{"error":"csrf"}`

### Requirement: The browser keeps no token

In `token` mode the app SHALL send the token only in the body of `POST /auth/token-login`, SHALL NOT write it to `sessionStorage`, `localStorage`, a cookie it sets, the URL or any variable that outlives the submit, and SHALL NOT send `Authorization` on its calls. At start it SHALL remove the key `paneloom.token` from `sessionStorage` and not read it. The page SHALL learn the actor and the CSRF value from `GET /api/v1/session` with the cookie.

#### Scenario: After a sign-in

- **WHEN** the person signs in with `T`
- **THEN** `sessionStorage` and `localStorage` have no value containing `T`, no call after the login carries `Authorization`, and the app shows the first screen

#### Scenario: The old key

- **GIVEN** `sessionStorage` holds `paneloom.token`
- **WHEN** the app starts
- **THEN** the key is removed, no request carries its value, and the sign-in screen shows once

#### Scenario: Reload keeps the session

- **WHEN** a signed-in page is reloaded
- **THEN** the app is signed in with no sign-in screen

### Requirement: Token mode signs out with POST /auth/logout

In `token` mode `POST /auth/logout` SHALL sign out under the rules of `oidc-login` ("Sign-out is POST only", "Sign-out ends the session in the store"): a valid cookie, the CSRF value, an acceptable `Origin`; the row is deleted, the cookie cleared and the answer `302` to `/`. `GET` and `HEAD` SHALL answer `404`. There is no RP-initiated sign-out in `token` mode.

#### Scenario: Sign out

- **WHEN** a token session posts `/auth/logout` with its CSRF value
- **THEN** the answer is `302` to `/`, the cookie is cleared and the row is gone

#### Scenario: GET

- **WHEN** `GET /auth/logout` is sent in `token` mode
- **THEN** the answer is `404` and the session still works
