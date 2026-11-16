# auth-modes Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

### Requirement: Mode selection

`AUTH_MODE` SHALL be `token` (default) or `oidc`; any other value is a configuration error that names the variable and not the value's neighbours. In `token` mode the behaviour of the `auth` requirement of `add-app-backend` SHALL be unchanged, including the `401` body and the header, and every request that passes SHALL act as the actor `{ kind: "static", role: "admin" }`. In `token` mode the variables `OIDC_*` and `PUBLIC_URL` SHALL be a configuration error when set. In `oidc` mode `AUTH_TOKEN` is optional; when set it SHALL keep working as an `admin` actor of kind `static`, and the start-up log SHALL say that it is enabled; when unset a request carrying it SHALL be `401`.

#### Scenario: Default is today

- **GIVEN** no `AUTH_MODE`
- **WHEN** the existing authentication scenarios run
- **THEN** every one passes unchanged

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
