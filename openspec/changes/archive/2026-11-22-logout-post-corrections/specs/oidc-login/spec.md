## MODIFIED Requirements

### Requirement: Sign-out is POST only

In `oidc` mode, `POST /auth/logout` SHALL sign out only when all of these hold:

- the request carries a session cookie that the service accepts: sealed by it, not expired, of any role, `none` included;
- the request carries the header `x-paneloom-csrf`, and its value equals that session's CSRF value, the value `GET /api/v1/session` returns as `csrf` (or the `no_access` answer returns, see `roles`), compared in constant time;
- the `Origin` header is absent or exactly `PUBLIC_URL`.

This is the same rule the API applies to a change from a cookie session, and the service SHALL use one implementation of it for both. A sign-out SHALL answer `302` with `Location: /` and clear the session cookie with `Set-Cookie: paneloom_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`, plus `; Secure` under an `https` `PUBLIC_URL`. Any other `POST` SHALL answer `403` `{"error":"csrf"}`, except a body the service does not accept: a `POST` whose `Content-Type` is a form (`application/x-www-form-urlencoded`, `multipart/form-data`) or `text/plain` SHALL answer `415` `{"error":"bad_request"}` before the rule is checked. That includes a request with no cookie, a cookie the service does not accept, no header, a wrong value, or another `Origin`. A refused `POST` SHALL send no `Set-Cookie` header, and the session SHALL keep working.

`GET /auth/logout` and `HEAD /auth/logout` SHALL NOT sign out. There SHALL be no `GET` route for `/auth/logout`. They SHALL get the server's ordinary `404` (for `GET` the body `{"error":"not_found"}`) with no `Set-Cookie`, whatever cookie or header they carry. Sign-out SHALL NOT call the provider: there is no RP-initiated logout, and the provider's own session is not ended. In `token` mode `/auth/logout` SHALL answer `404` to `GET` and to `POST`.

#### Scenario: A proper POST signs out

- **GIVEN** a signed-in session cookie and the `csrf` that `GET /api/v1/session` returned with it
- **WHEN** `POST /auth/logout` is sent with the cookie, `x-paneloom-csrf: <csrf>` and either no `Origin` or `Origin: <PUBLIC_URL>`
- **THEN** the answer is `302` with `Location: /` and `Set-Cookie: paneloom_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`, and `GET /api/v1/session` with the cookie jar after that answer is `401`

#### Scenario: GET does not sign out

- **GIVEN** a signed-in session cookie
- **WHEN** `GET /auth/logout` (and `HEAD /auth/logout`) is sent with the cookie, with and without `x-paneloom-csrf: <csrf>`
- **THEN** each answer is `404` (for `GET` the body `{"error":"not_found"}`) with no `Set-Cookie` header, and `GET /api/v1/session` with the same cookie still answers `200`

#### Scenario: POST without the CSRF value does not sign out

- **GIVEN** a signed-in session cookie and its `csrf`
- **WHEN** `POST /auth/logout` is sent with the cookie and no `x-paneloom-csrf`, then with an empty value, then with a wrong value (the `csrf` of another session, and the right value with one character changed), then with the right value and `Origin: https://evil.example`
- **THEN** each answer is `403` `{"error":"csrf"}` with no `Set-Cookie` header, and after all of them `GET /api/v1/session` with the same cookie still answers `200`

#### Scenario: POST without a session does not answer with a cleared cookie

- **WHEN** `POST /auth/logout` is sent with no cookie, and with a `paneloom_session` cookie that is not one of the service's (an altered value), each with some `x-paneloom-csrf` value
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

- **WHEN** the service runs in `token` mode and `GET /auth/logout` and `POST /auth/logout` are sent
- **THEN** both answer `404`

#### Scenario: A form or text body is refused before the rule
- **GIVEN** a signed-in session cookie
- **WHEN** `POST /auth/logout` is sent with that cookie and a body of `application/x-www-form-urlencoded`, `multipart/form-data` or `text/plain`, with and without a foreign `Origin`
- **THEN** each answer is `415` `{"error":"bad_request"}` with no `Set-Cookie` header, and `GET /api/v1/session` with the same cookie still answers `200`
