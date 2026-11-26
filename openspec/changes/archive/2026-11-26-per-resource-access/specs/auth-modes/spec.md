## ADDED Requirements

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
