## MODIFIED Requirements

### Requirement: Mode selection

`AUTH_MODE` SHALL be `token` (default) or `oidc`; any other value is a configuration error that names the variable and not the value's neighbours. In `token` mode the behaviour of the `auth` requirement of `add-app-backend` SHALL be unchanged, including the `401` body and the header, and every request that passes SHALL act as the actor `{ kind: "static", role: "admin" }`. In `token` mode the variables `OIDC_*` SHALL be a configuration error when set; `PUBLIC_URL` is optional there (see "The Host header is checked"). In `oidc` mode `AUTH_TOKEN` is optional; when set it SHALL keep working as an `admin` actor of kind `static`, and the start-up log SHALL say that it is enabled; when unset a request carrying it SHALL be `401`.

#### Scenario: Default is today

- **GIVEN** no `AUTH_MODE`
- **WHEN** the existing authentication scenarios run
- **THEN** every one passes unchanged

#### Scenario: PUBLIC_URL in token mode

- **WHEN** the service starts with `AUTH_MODE=token` and `PUBLIC_URL=https://paneloom.example.com`
- **THEN** it starts and `PUBLIC_URL` is the origin of the Host check

#### Scenario: Half configuration

- **WHEN** the service starts with `AUTH_MODE=token` and `OIDC_ISSUER` set, or with `AUTH_MODE=oidc` and `OIDC_CLIENT_ID` missing
- **THEN** it exits with the configuration error and names the variable, not any secret value

#### Scenario: Break-glass token

- **GIVEN** `AUTH_MODE=oidc` and `AUTH_TOKEN` set
- **WHEN** `GET /api/v1/session` is sent with that token
- **THEN** the answer is `200` with `actor.kind` `"static"` and `actor.role` `"admin"`

## ADDED Requirements

### Requirement: The Host header is checked

Every request SHALL be answered `421` with the body `{ "error": "misdirected_request" }` (and the usual `x-request-id`, `traceparent` and `cache-control: no-store` headers) when its `Host` header is missing or is not allowed. Allowed are: the host of `PUBLIC_URL` (`new URL(PUBLIC_URL).host`, so the port is part of it when it is not the default for the scheme), compared case-insensitively; and the names `localhost`, `127.0.0.1` and `[::1]` on any port. When `PUBLIC_URL` is unset only the loopback names are allowed. The paths `/livez`, `/readyz` and `/startupz` SHALL be exempt and answer whatever the `Host` is. The check SHALL run before authentication and before any route, static files and unknown paths included. `PUBLIC_URL` SHALL be optional in `token` mode: an `https://` or `http://` origin without a path, query, fragment or credentials, anything else a configuration error that names `PUBLIC_URL`.

#### Scenario: A rebound name is refused

- **WHEN** `GET /api/v1/session` is sent with `Host: rebind.attacker.example:8080` and the correct token
- **THEN** the answer is `421` with `{ "error": "misdirected_request" }` and no actor is resolved

#### Scenario: Loopback without PUBLIC_URL

- **GIVEN** `PUBLIC_URL` is unset
- **WHEN** a request carries `Host: 127.0.0.1:8080`, `localhost`, `LOCALHOST:1` or `[::1]:8080`
- **THEN** it is handled as usual
- **AND** `Host: paneloom.example.com`, `127.0.0.1.attacker.example`, `localhost.attacker.example:8080`, `0.0.0.0:8080` and `[::2]:8080` are `421`

#### Scenario: PUBLIC_URL names the host

- **GIVEN** `PUBLIC_URL=https://paneloom.example.com`
- **WHEN** a request carries `Host: paneloom.example.com` or `PANELOOM.example.com`
- **THEN** it is handled as usual
- **AND** `Host: paneloom.example.com:8443` and `Host: other.example.com` are `421`

#### Scenario: A port in PUBLIC_URL is part of the match

- **GIVEN** `PUBLIC_URL=http://10.0.0.5:8080`
- **WHEN** a request carries `Host: 10.0.0.5:8080`
- **THEN** it is handled as usual, and `Host: 10.0.0.5` is `421`
