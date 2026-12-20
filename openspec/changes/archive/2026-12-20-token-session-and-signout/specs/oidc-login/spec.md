## MODIFIED Requirements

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
