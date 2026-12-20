# oidc-login Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

### Requirement: Configuration and discovery

In `oidc` mode the service SHALL require `OIDC_ISSUER` (an `https://` URL, or `http://` only when the host is a loopback address), `OIDC_CLIENT_ID`, `PUBLIC_URL` (the origin the browser uses; the redirect URI is `PUBLIC_URL/auth/callback`), and accept `OIDC_CLIENT_SECRET` or `OIDC_CLIENT_SECRET_FILE` (optional), `OIDC_SCOPES` (default `openid profile`), `OIDC_ROLE_CLAIM` (default `groups`), `OIDC_ROLE_MAP`, `OIDC_DEFAULT_ROLE` (`none`, `viewer`, `editor` or `admin`; default `none`: a person in no mapped group has no access, see `roles`), `OIDC_PROVIDER_NAME` (the label on the sign-in button, default `your identity provider`), `SESSION_TTL` (seconds, 300 to 86400, default 28800). At start the service SHALL fetch `<issuer>/.well-known/openid-configuration`, require its `issuer` to equal `OIDC_ISSUER` exactly, and require the authorization, token and JWKS endpoints. A failure SHALL stop the start with a configuration error. Requests to the issuer SHALL NOT follow redirects, SHALL have a timeout of 10 seconds, and SHALL NOT log secrets.

#### Scenario: Discovery mismatch

- **GIVEN** a fake issuer whose document names a different `issuer`
- **WHEN** the service starts
- **THEN** it exits with a configuration error naming `OIDC_ISSUER`

#### Scenario: Plain http issuer

- **WHEN** `OIDC_ISSUER` is `http://idp.example.com`
- **THEN** the start fails; `http://127.0.0.1:<port>` is accepted

### Requirement: Login and callback

`GET /auth/login` SHALL redirect (`302`) to the authorization endpoint with `response_type=code`, `client_id`, `redirect_uri`, `scope`, a random `state`, a random `nonce`, and a PKCE `code_challenge` (`S256`), and set a short-lived (10 minutes) sealed cookie holding the state, nonce and verifier. `GET /auth/callback` SHALL refuse a missing or mismatched `state`, an expired or missing login cookie, a missing `code`, and an `error` parameter, and SHALL refuse a code the issuer rejects and an ID token that is not accepted (a bad signature, issuer, audience or expiry, or a `nonce` that differs). A refusal SHALL be a redirect (`302`) to `/?notice=oidc_failed`, with the login cookie cleared, no session cookie, and nothing of the request or of the provider's answer (an `error` or `error_description`, the code, the state) in the address, the body or the log; the sign-in screen shows the fixed sentence of `sign-in-page`, "OIDC failures lead to the sign-in screen". There SHALL be no HTML page from the callback. Otherwise the callback SHALL exchange the code at the token endpoint with the verifier, validate the ID token as in the next requirement and require its `nonce` to match, map the role, clear the login cookie, set the session cookie and redirect to `/`. A person whose mapped role is `none` SHALL get a session with the role `none` (see `roles`, "No role means no access"): the callback redirects to `/` as for any role, and a warning without the person's name or email is logged. `POST /auth/logout` SHALL sign out as in "Sign-out is POST only"; `GET /auth/logout` SHALL NOT sign out. `/auth/login` and `/auth/callback` SHALL exist only in `oidc` mode and answer `404` otherwise; `/auth/logout` exists in both modes (see `token-session`). They SHALL be reachable without a credential and SHALL be listed in `docs/api.md` apart from `/api/v1`.

#### Scenario: Full flow against a fake issuer

- **WHEN** a client follows `/auth/login`, the fake issuer returns a code, and the client calls the callback
- **THEN** a session cookie is set, `GET /api/v1/session` with it answers the actor with the mapped role, and the label is the issuer's `name` claim

#### Scenario: Forged or replayed callback

- **WHEN** the callback is called with a wrong `state`, with no login cookie, with a code the issuer rejects, and with an ID token whose `nonce` differs
- **THEN** each answers `302` with `Location: /?notice=oidc_failed`, sets no session cookie and clears the login cookie, and the body, the address and the log hold no part of the input

#### Scenario: The provider reports an error

- **WHEN** the callback is called with `error=access_denied&error_description=<text>`
- **THEN** it answers `302` to `/?notice=oidc_failed`, and neither `access_denied` nor the text is in the `Location`, the body or the log

#### Scenario: No page

- **WHEN** any refusal of the callback is read
- **THEN** its content type is not `text/html` and the body is empty

#### Scenario: Cookie flags

- **WHEN** the session cookie is set under an `https` `PUBLIC_URL`
- **THEN** it has `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` and a `Max-Age` equal to `SESSION_TTL`; under `http://localhost` the `Secure` flag is absent

### Requirement: Token validation

An ID token or a bearer JWT SHALL be accepted only when: its algorithm is `RS256`, `ES256` or `PS256` (`none` and every HMAC algorithm are refused); its `kid` selects a key of the issuer's JWKS (an unknown `kid` refreshes the JWKS at most once a minute); the signature verifies; `iss` equals `OIDC_ISSUER`; `aud` contains `OIDC_CLIENT_ID`; `exp` is in the future and `nbf`, if present, is not, each with a 60 second tolerance; and `sub` is a non-empty string. A bearer JWT SHALL additionally be refused when it is an ID token meant for another audience.

#### Scenario: Forgery corpus

- **WHEN** tokens with `alg: none`, HS256 signed with the issuer's public key as the secret, a wrong `iss`, a wrong `aud`, an expired `exp`, a future `nbf`, an unknown `kid`, a tampered payload, and a truncated signature are presented as bearer credentials
- **THEN** every one is `401` `{"error":"unauthorized"}`

#### Scenario: Key rotation

- **GIVEN** the issuer publishes a new key and signs with it
- **WHEN** a token with the new `kid` arrives
- **THEN** the JWKS is refreshed once and the token is accepted; a second unknown `kid` within a minute does not refetch

### Requirement: Session cookie and CSRF

The session cookie SHALL be sealed with AES-256-GCM under a key derived from `SECRET_KEY` by HKDF with a fixed context string, SHALL hold only `{ sub hash, label, role, exp }`, and SHALL NOT hold any token of the issuer. A tampered or expired cookie SHALL be `401`. A request authenticated by cookie that uses `POST`, `PUT`, `PATCH` or `DELETE` SHALL carry the header `x-paneloom-csrf` equal to the value `GET /api/v1/session` returned for that session (an HMAC of the session id), compared in constant time, and, when an `Origin` header is present, it SHALL equal `PUBLIC_URL`'s origin; otherwise the answer is `403` `{"error":"csrf"}`. Bearer requests are not subject to this check.

#### Scenario: Cross-site post

- **WHEN** a `DELETE /api/v1/sources/<id>` arrives with a valid session cookie, no `x-paneloom-csrf`, and `Origin: https://evil.example`
- **THEN** the answer is `403` `{"error":"csrf"}` and nothing is deleted

#### Scenario: Same-site post

- **WHEN** the same request carries the header from `GET /api/v1/session` and the matching `Origin`
- **THEN** the role check decides

#### Scenario: Tampered cookie

- **WHEN** one byte of the cookie is changed
- **THEN** the answer is `401`

### Requirement: Sign-out is POST only

In `oidc` mode, `POST /auth/logout` SHALL sign out only when all of these hold:

- the request carries a session cookie that the service accepts: sealed by it, not expired, of any role, `none` included;
- the request carries the header `x-paneloom-csrf`, and its value equals that session's CSRF value, the value `GET /api/v1/session` returns as `csrf` (or the `no_access` answer returns, see `roles`), compared in constant time;
- the `Origin` header is absent or exactly `PUBLIC_URL`.

This is the same rule the API applies to a change from a cookie session, and the service SHALL use one implementation of it for both. A sign-out SHALL answer `302` with `Location: /` and clear the session cookie (its name by the rule "Cookie names under https") with `Set-Cookie: <name>=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`, plus `; Secure` under an `https` `PUBLIC_URL`. Any other `POST` SHALL answer `403` `{"error":"csrf"}`, except a body the service does not accept: a `POST` whose `Content-Type` is a form (`application/x-www-form-urlencoded`, `multipart/form-data`) or `text/plain` SHALL answer `415` `{"error":"bad_request"}` before the rule is checked. That includes a request with no cookie, a cookie the service does not accept, no header, a wrong value, or another `Origin`. A refused `POST` SHALL send no `Set-Cookie` header, and the session SHALL keep working.

`GET /auth/logout` and `HEAD /auth/logout` SHALL NOT sign out. There SHALL be no `GET` route for `/auth/logout`. They SHALL get the server's ordinary `404` (for `GET` the body `{"error":"not_found"}`) with no `Set-Cookie`, whatever cookie or header they carry. Sign-out SHALL NOT call the provider: there is no RP-initiated logout, and the provider's own session is not ended. In `token` mode `POST /auth/logout` SHALL sign out a token session by the same rules (see `token-session`) and `GET` and `HEAD` SHALL answer `404`.

#### Scenario: A proper POST signs out

- **GIVEN** a signed-in session cookie and the `csrf` that `GET /api/v1/session` returned with it
- **WHEN** `POST /auth/logout` is sent with the cookie, `x-paneloom-csrf: <csrf>` and either no `Origin` or `Origin: <PUBLIC_URL>`
- **THEN** the answer is `302` with `Location: /` and `Set-Cookie: <name>=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax` (`<name>` as in "Cookie names under https"), and `GET /api/v1/session` with the cookie jar after that answer is `401`

#### Scenario: GET does not sign out

- **GIVEN** a signed-in session cookie
- **WHEN** `GET /auth/logout` (and `HEAD /auth/logout`) is sent with the cookie, with and without `x-paneloom-csrf: <csrf>`
- **THEN** each answer is `404` (for `GET` the body `{"error":"not_found"}`) with no `Set-Cookie` header, and `GET /api/v1/session` with the same cookie still answers `200`

#### Scenario: POST without the CSRF value does not sign out

- **GIVEN** a signed-in session cookie and its `csrf`
- **WHEN** `POST /auth/logout` is sent with the cookie and no `x-paneloom-csrf`, then with an empty value, then with a wrong value (the `csrf` of another session, and the right value with one character changed), then with the right value and `Origin: https://evil.example`
- **THEN** each answer is `403` `{"error":"csrf"}` with no `Set-Cookie` header, and after all of them `GET /api/v1/session` with the same cookie still answers `200`

#### Scenario: POST without a session does not answer with a cleared cookie

- **WHEN** `POST /auth/logout` is sent with no cookie, and with a session cookie that is not one of the service's (an altered value), each with some `x-paneloom-csrf` value
- **THEN** each answer is `403` `{"error":"csrf"}` with no `Set-Cookie` header

#### Scenario: Another site cannot sign a person out

- **GIVEN** a browser signed in to the app, and a page on another origin. That covers a page on another port of the same host, where the browser still sends the `SameSite=Lax` cookie, and a page on another host
- **WHEN** that page loads `<img src="<PUBLIC_URL>/auth/logout">`, navigates the top window to `<PUBLIC_URL>/auth/logout` (a link that is followed), auto-submits `<form method="post" action="<PUBLIC_URL>/auth/logout">` (empty, and with a field named `x-paneloom-csrf`), and calls `fetch("<PUBLIC_URL>/auth/logout", { method: "POST", credentials: "include" })` with and without the header `x-paneloom-csrf`
- **THEN** none of them signs the person out: opening the app afterwards in the same browser shows the signed-in app, and its `GET /api/v1/session` answers `200`

#### Scenario: A person with no role can sign out

- **GIVEN** a session cookie with the role `none`, and the `csrf` of its `403` `no_access` answer
- **WHEN** `POST /auth/logout` is sent with the cookie and `x-paneloom-csrf: <csrf>`
- **THEN** the answer is `302` to `/` with the session cookie cleared

#### Scenario: Token mode

- **WHEN** the service runs in `token` mode and `GET /auth/logout` is sent, and a token session posts `POST /auth/logout` with its `x-paneloom-csrf`
- **THEN** the `GET` answers `404` and the `POST` answers `302` to `/` and clears the cookie

#### Scenario: A form or text body is refused before the rule
- **GIVEN** a signed-in session cookie
- **WHEN** `POST /auth/logout` is sent with that cookie and a body of `application/x-www-form-urlencoded`, `multipart/form-data` or `text/plain`, with and without a foreign `Origin`
- **THEN** each answer is `415` `{"error":"bad_request"}` with no `Set-Cookie` header, and `GET /api/v1/session` with the same cookie still answers `200`

### Requirement: The groups of the ID token travel with the session

This requirement extends the living `oidc-login`. `OIDC_GROUP_CLAIM` SHALL be optional, a claim name by the rule of `OIDC_ROLE_CLAIM` (1 to 100 characters of letters, digits and `_:./-`), default the value of `OIDC_ROLE_CLAIM`; anything else a configuration error that names the variable. The sealed session SHALL hold the groups as `resource-access` says and the bearer JWT path SHALL read them from the token on each request. A person with no group SHALL have an empty list, not an error. The role mapping (`OIDC_ROLE_MAP`, `OIDC_DEFAULT_ROLE`) SHALL be unchanged, and a person with the role `none` SHALL still get `403` `no_access` before any grant is looked at.

#### Scenario: A separate claim

- **GIVEN** `OIDC_ROLE_CLAIM=roles` and `OIDC_GROUP_CLAIM=teams`
- **WHEN** a person signs in with `roles=["editor"]` and `teams=["finance"]`
- **THEN** the role comes from `roles` and the groups are `["finance"]`

#### Scenario: Default claim

- **GIVEN** no `OIDC_GROUP_CLAIM`
- **WHEN** a person signs in with `groups=["eng","finance"]`
- **THEN** the groups are `["eng","finance"]`

#### Scenario: A bad claim name

- **WHEN** the service starts with `OIDC_GROUP_CLAIM` of 101 characters
- **THEN** it exits with a configuration error that names the variable

### Requirement: Sign-out at the provider

Discovery SHALL read the optional `end_session_endpoint` (kept only if `https`, or `http` on loopback). When `rpLogout` is true and it exists, a valid `POST /auth/logout` SHALL clear the cookie and answer `200` `{"endSession":"<url>"}` instead of `302`. The URL is the endpoint with `client_id`, `post_logout_redirect_uri=PUBLIC_URL/` and, if the session holds an ID token, `id_token_hint`. Otherwise sign-out is unchanged.

#### Scenario: On, with an endpoint

- **GIVEN** `rpLogout` is true and the fake issuer has an `end_session_endpoint`
- **WHEN** a signed-in person posts a valid sign-out
- **THEN** the answer is `200` with an `endSession` URL holding `id_token_hint`, `client_id` and `post_logout_redirect_uri`, and the session cookie is cleared

#### Scenario: Off or no endpoint

- **WHEN** `rpLogout` is false, or the issuer has no `end_session_endpoint`
- **THEN** the answer is `302` to `/` with the cookie cleared

#### Scenario: Refused request

- **WHEN** the CSRF rule fails
- **THEN** the answer is `403` `csrf`, with no `endSession` and no `Set-Cookie`

### Requirement: The ID token in the session

This requirement is the one exception to "Session cookie and CSRF" (no issuer token in the cookie). When `rpLogout` is true and the endpoint exists at sign-in, the session MAY hold the ID token, sealed like the rest and never returned, logged or readable by the browser. It SHALL be left out if the sealed cookie would pass 3 500 bytes. With `rpLogout` false it SHALL NOT be stored.

#### Scenario: Off

- **WHEN** a person signs in with `rpLogout` false
- **THEN** the unsealed session has no token

#### Scenario: Too large

- **WHEN** the ID token would make the cookie larger than 3 500 bytes
- **THEN** the session has no token and sign-out sends `client_id` only

### Requirement: A session lives in the store

A sign-in SHALL insert a `sessions` row (`sid`, `person_id`, `expires_at` = the store's `now()` plus `SESSION_TTL`) with the `sid` of the sealed cookie. The cookie SHALL be accepted only while its row exists and has not expired, else `401`; a store error SHALL NOT be `401`. Expired rows SHALL be deleted at each sign-in. A cookie with no row, such as one sealed before this change, SHALL be refused.

#### Scenario: A live session

- **GIVEN** a person signed in
- **WHEN** a request carries the cookie
- **THEN** it is accepted, and one `sessions` row with that `sid` and the person's id exists

#### Scenario: A copied cookie after sign-out

- **GIVEN** a cookie copied before the person signed out with a valid `POST /auth/logout`
- **WHEN** the copy is sent
- **THEN** the answer is `401`, and the row is gone

#### Scenario: A row deleted by an operator

- **WHEN** the row of a live session is deleted with SQL
- **THEN** the next request with that cookie is `401`, and other sessions of the person still work

#### Scenario: Old cookies

- **GIVEN** a cookie sealed before the upgrade
- **WHEN** it is sent after it
- **THEN** the answer is `401` and the person signs in again

### Requirement: Sign-out ends the session in the store

A valid `POST /auth/logout` (the rules of "Sign-out is POST only" unchanged) SHALL delete the row of the session before it answers. A refused `POST` SHALL delete nothing. If the delete fails the answer SHALL be an error and the cookie SHALL NOT be cleared, so the session stays valid and the app says the sign-out did not complete (see `app-navigation`, "Account menu").

#### Scenario: Sign-out deletes the row

- **WHEN** a person posts a valid sign-out
- **THEN** the answer is as before and no `sessions` row with that `sid` exists

#### Scenario: A refused sign-out

- **WHEN** the CSRF rule fails
- **THEN** the answer is `403` `csrf` and the row is still there

#### Scenario: A failed delete

- **GIVEN** the `sessions` delete fails
- **WHEN** a valid sign-out is posted
- **THEN** the answer is `500`, there is no `Set-Cookie`, and the cookie still works

### Requirement: The session lifetime bounds the role

`SESSION_TTL` SHALL be 300 to 86400 seconds (default 28800); a larger value is a configuration error naming the variable. This replaces the upper bound of 604800 in "Configuration and discovery". The role and the groups of a session are those of the sign-in; a change at the provider is seen at the next sign-in, at most `SESSION_TTL` later. A bearer JWT is unchanged.

#### Scenario: The upper bound

- **WHEN** `serve` starts in `oidc` mode with `SESSION_TTL=86401`, and with `86400`
- **THEN** the first exits `1` naming `SESSION_TTL`, the second starts

#### Scenario: Token mode

- **WHEN** `AUTH_MODE=token` is used with a token
- **THEN** no `sessions` row is read or written

### Requirement: Cookie names under https

Under an `https` `PUBLIC_URL` the session cookie SHALL be named `__Host-paneloom_session` (`Secure`, `Path=/`, no `Domain`) and the login cookie `__Secure-paneloom_login` (`Path=/auth`); under `http` they keep `paneloom_session` and `paneloom_login`. The service SHALL read only the names of its mode: under https a cookie `paneloom_session` SHALL be ignored (`401`). Sign-out SHALL clear the cookie of its mode. This replaces the name in "Cookie flags" and in the sign-out `Set-Cookie`.

#### Scenario: https

- **WHEN** a sign-in completes under `PUBLIC_URL=https://paneloom.example.test`
- **THEN** `Set-Cookie` starts `__Host-paneloom_session=`, has `Secure`, `Path=/` and no `Domain`

#### Scenario: A planted old name

- **GIVEN** https mode and a valid session value
- **WHEN** a request carries it as `paneloom_session`
- **THEN** the answer is `401`

#### Scenario: http localhost

- **WHEN** a sign-in completes under `http://localhost:8080`
- **THEN** the cookie is `paneloom_session` without `Secure`, and works

#### Scenario: Upgrade

- **WHEN** a browser holding `paneloom_session` calls the service under https after the upgrade
- **THEN** it is `401`, a new sign-in sets `__Host-paneloom_session` and works
