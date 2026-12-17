## ADDED Requirements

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
