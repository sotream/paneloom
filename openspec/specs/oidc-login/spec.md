# oidc-login Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

### Requirement: Configuration and discovery

In `oidc` mode the service SHALL require `OIDC_ISSUER` (an `https://` URL, or `http://` only when the host is a loopback address), `OIDC_CLIENT_ID`, `PUBLIC_URL` (the origin the browser uses; the redirect URI is `PUBLIC_URL/auth/callback`), and accept `OIDC_CLIENT_SECRET` or `OIDC_CLIENT_SECRET_FILE` (optional), `OIDC_SCOPES` (default `openid profile`), `OIDC_ROLE_CLAIM` (default `groups`), `OIDC_ROLE_MAP`, `OIDC_DEFAULT_ROLE` (`none`, `viewer`, `editor` or `admin`; default `none`: a person in no mapped group has no access, see `roles`), `OIDC_PROVIDER_NAME` (the label on the sign-in button, default `your identity provider`), `SESSION_TTL` (seconds, 300 to 604800, default 28800). At start the service SHALL fetch `<issuer>/.well-known/openid-configuration`, require its `issuer` to equal `OIDC_ISSUER` exactly, and require the authorization, token and JWKS endpoints. A failure SHALL stop the start with a configuration error. Requests to the issuer SHALL NOT follow redirects, SHALL have a timeout of 10 seconds, and SHALL NOT log secrets.

#### Scenario: Discovery mismatch

- **GIVEN** a fake issuer whose document names a different `issuer`
- **WHEN** the service starts
- **THEN** it exits with a configuration error naming `OIDC_ISSUER`

#### Scenario: Plain http issuer

- **WHEN** `OIDC_ISSUER` is `http://idp.example.com`
- **THEN** the start fails; `http://127.0.0.1:<port>` is accepted

### Requirement: Login and callback

`GET /auth/login` SHALL redirect (`302`) to the authorization endpoint with `response_type=code`, `client_id`, `redirect_uri`, `scope`, a random `state`, a random `nonce`, and a PKCE `code_challenge` (`S256`), and set a short-lived (10 minutes) sealed cookie holding the state, nonce and verifier. `GET /auth/callback` SHALL refuse a missing or mismatched `state`, an expired or missing login cookie, a missing `code`, and an `error` parameter, and SHALL refuse a code the issuer rejects and an ID token that is not accepted (a bad signature, issuer, audience or expiry, or a `nonce` that differs). A refusal SHALL be a redirect (`302`) to `/?notice=oidc_failed`, with the login cookie cleared, no session cookie, and nothing of the request or of the provider's answer (an `error` or `error_description`, the code, the state) in the address, the body or the log; the sign-in screen shows the fixed sentence of `sign-in-page`, "OIDC failures lead to the sign-in screen". There SHALL be no HTML page from the callback. Otherwise the callback SHALL exchange the code at the token endpoint with the verifier, validate the ID token as in the next requirement and require its `nonce` to match, map the role, clear the login cookie, set the session cookie and redirect to `/`. A person whose mapped role is `none` SHALL get a session with the role `none` (see `roles`, "No role means no access"): the callback redirects to `/` as for any role, and a warning without the person's name or email is logged. `GET /auth/logout` (and `POST`) SHALL clear the session cookie and redirect to `/`. These routes SHALL exist only in `oidc` mode and answer `404` otherwise. They SHALL be reachable without a credential and SHALL be listed in `docs/api.md` apart from `/api/v1`.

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
