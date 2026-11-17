## MODIFIED Requirements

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

`GET /auth/login` SHALL redirect (`302`) to the authorization endpoint with `response_type=code`, `client_id`, `redirect_uri`, `scope`, a random `state`, a random `nonce`, and a PKCE `code_challenge` (`S256`), and set a short-lived (10 minutes) sealed cookie holding the state, nonce and verifier. `GET /auth/callback` SHALL refuse (`400`, a fixed page with no echo of input) a missing or mismatched `state`, an expired or missing login cookie, and an `error` parameter; otherwise it SHALL exchange the code at the token endpoint with the verifier, validate the ID token as in the next requirement and require its `nonce` to match, map the role, clear the login cookie, set the session cookie and redirect to `/`. A person whose mapped role is `none` SHALL get a session with the role `none` (see `roles`, "No role means no access"): the callback redirects to `/` as for any role, and a warning without the person's name or email is logged. `GET /auth/logout` (and `POST`) SHALL clear the session cookie and redirect to `/`. These routes SHALL exist only in `oidc` mode and answer `404` otherwise. They SHALL be reachable without a credential and SHALL be listed in `docs/api.md` apart from `/api/v1`.

#### Scenario: Full flow against a fake issuer

- **WHEN** a client follows `/auth/login`, the fake issuer returns a code, and the client calls the callback
- **THEN** a session cookie is set, `GET /api/v1/session` with it answers the actor with the mapped role, and the label is the issuer's `name` claim

#### Scenario: Forged or replayed callback

- **WHEN** the callback is called with a wrong `state`, with no login cookie, with a code the issuer rejects, and with an ID token whose `nonce` differs
- **THEN** each is `400` or `401` with no session cookie and no echo of the input

#### Scenario: Cookie flags

- **WHEN** the session cookie is set under an `https` `PUBLIC_URL`
- **THEN** it has `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` and a `Max-Age` equal to `SESSION_TTL`; under `http://localhost` the `Secure` flag is absent
