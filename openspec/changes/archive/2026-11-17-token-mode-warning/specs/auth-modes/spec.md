## ADDED Requirements

### Requirement: Token mode warns when it is reachable by name

In `AUTH_MODE=token`, when `PUBLIC_URL` is set to a host other than `localhost`, `127.0.0.1` and `[::1]`, the service SHALL log exactly one `warn` line at startup, "Token mode has no roles: anyone with the token is an admin. Use AUTH_MODE=oidc for people.", and SHALL NOT log the token or any secret. It SHALL log no such line when `PUBLIC_URL` is unset or loopback, or in `AUTH_MODE=oidc`.

#### Scenario: Public name in token mode

- **GIVEN** `AUTH_MODE=token` and `PUBLIC_URL=https://paneloom.example.com`
- **WHEN** the service starts
- **THEN** the warning is logged once

#### Scenario: Loopback, unset or oidc

- **GIVEN** `PUBLIC_URL` is `http://localhost:8080`, or unset, or `AUTH_MODE=oidc`
- **WHEN** the service starts
- **THEN** no such warning is logged
