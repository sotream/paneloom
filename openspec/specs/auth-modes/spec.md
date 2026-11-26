# auth-modes Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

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

### Requirement: Credentials accepted

In `oidc` mode a request to `/api/v1` SHALL be authenticated by exactly one of, in this order: the session cookie, a bearer API token (`pnl_` prefix), a bearer JWT from the configured issuer, the static token. A request that carries a credential that fails SHALL be `401` with the existing body and `www-authenticate: Bearer`, with the same body for every cause, and SHALL NOT fall through to a later kind. A credential SHALL never appear in a log line, a response or an error. `GET /api/v1/session` SHALL return `{ ok, version, actor: { kind, role, label }, csrf? }`; `csrf` is present only for cookie sessions.

#### Scenario: One kind decides

- **WHEN** a request carries a valid session cookie and an invalid bearer token
- **THEN** the session cookie is evaluated first and the request is accepted as that user

#### Scenario: Bad credential does not fall through

- **WHEN** a request carries an expired JWT and, in the same header set, nothing else
- **THEN** the answer is `401` `{"error":"unauthorized"}`

#### Scenario: Not logged

- **WHEN** requests with valid and invalid credentials of every kind have been sent and the process output is read
- **THEN** none of the credential values appears in it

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

### Requirement: Token mode is unchanged by per-resource access

This requirement extends "Mode selection" of the living `auth-modes`. In `AUTH_MODE=token` every request that passes the static token SHALL stay the actor `{ kind: "static", role: "admin" }` and SHALL see every dashboard and every source, whatever their `access`. No new variable SHALL be required, no response of an existing route SHALL change shape for the static token apart from the added `access` and `restricted` fields, and `GET /api/v1/session` SHALL be unchanged. An API token, in either mode, MAY be a principal of a grant and is then filtered like any non-admin account; an admin API token sees everything.

#### Scenario: The default is today

- **GIVEN** `AUTH_MODE=token` and a store upgraded from the previous schema
- **WHEN** the existing authentication and role scenarios run
- **THEN** every one passes unchanged

#### Scenario: Static token and a restricted resource

- **GIVEN** a restricted dashboard with no grants
- **WHEN** the static token lists dashboards and runs a widget of it
- **THEN** it is listed and the run is `200`

#### Scenario: A token with a grant

- **GIVEN** a restricted dashboard with a `view` grant for an API token of role `viewer`
- **WHEN** that token runs a widget of it, and another viewer token does
- **THEN** the first is `200` and the second is `404` `dashboard_not_found`
