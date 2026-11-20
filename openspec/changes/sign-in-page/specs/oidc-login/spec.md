## MODIFIED Requirements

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
