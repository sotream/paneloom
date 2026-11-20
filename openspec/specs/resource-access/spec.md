# resource-access Specification

## Purpose
TBD - created by archiving change share-effective-level. Update Purpose after archive.

## Requirements

### Requirement: A grant shows what it gives

Each grant in the answers of `GET` and `POST /api/v1/dashboards/:id/grants` and `GET` and `POST /api/v1/sources/:id/grants` SHALL carry `effectiveLevel` beside `level`: the level the grant gives its principal after the role ceiling of "Access grants never raise a role", computed by the same rule as a request. For a `user`, the role SHALL be the one stored in `people` (the last sign-in); for a `token`, the current `api_tokens.role`; for a `group`, there is no ceiling and `effectiveLevel` SHALL equal `level`. On a dashboard the ceiling of `viewer` is `view` and of `editor` and `admin` is `manage`; on a source every role reaches `use`. `effectiveLevel` SHALL be `null` when the grant gives nothing: a person with no role or no stored role, a person not in `people`, and a token that is revoked, expired or unknown. It SHALL NOT depend on the resource's `mode`, and it SHALL never be higher than what a request by that principal gets from the grant.

Each grant SHALL also carry `limit`, which says why `effectiveLevel` differs from `level`, and is absent when it does not: `"role"` when the role ceiling lowers the level (`effectiveLevel` is a level below `level`); `"unknown_role"` when the principal is a person whose stored role is `NULL` (no role at the last sign-in, or recorded before the role was stored), `effectiveLevel` being `null`; `"inactive"` when the principal cannot act at all (a token that is revoked, expired or unknown, a person not in `people`), `effectiveLevel` being `null`. A group never has `limit`. Both fields are read-only: a body that carries `effectiveLevel` or `limit` is `400` like any other unknown key.

#### Scenario: A viewer's edit grant

- **GIVEN** a restricted dashboard and a person whose last sign-in had the role `viewer`
- **WHEN** a manager grants them `edit` and reads `GET /dashboards/{id}/grants`
- **THEN** the `POST` answer and the list both show `level: "edit"`, `effectiveLevel: "view"`, `limit: "role"`

#### Scenario: An editor's grant is unchanged

- **WHEN** a person whose last role is `editor` holds `manage`
- **THEN** the grant shows `level: "manage"`, `effectiveLevel: "manage"` and no `limit`

#### Scenario: Unknown role

- **GIVEN** a person recorded in `people` with no role
- **THEN** their grant shows `effectiveLevel: null`, `limit: "unknown_role"`

#### Scenario: A token

- **GIVEN** a grant of `manage` to a token of role `viewer`, and one to a revoked token
- **THEN** the first shows `effectiveLevel: "view"`, `limit: "role"`, the second `effectiveLevel: null`, `limit: "inactive"`

#### Scenario: A group

- **WHEN** a group holds `edit`
- **THEN** its grant shows `effectiveLevel: "edit"` and no `limit`

#### Scenario: The answer agrees with the request

- **GIVEN** a restricted dashboard and a viewer holding a grant of `edit`
- **WHEN** the viewer reads the dashboard and tries `PUT`
- **THEN** the read is `200` and `PUT` is `403`, as `effectiveLevel: "view"` says

### Requirement: The people directory carries the role

`people` SHALL gain a nullable `role`, written with the label each time a person is recorded (a sign-in, or a bearer JWT at most once in 10 minutes per id): the role of that actor, `viewer`, `editor` or `admin`, and `NULL` for no role. `GET /api/v1/people?q=` SHALL answer `{ people: [{ id, label, role }] }`, `role` being that value or `null`; the rest of the answer (at most 20, the label without an email address, `editor` or above) is unchanged.

#### Scenario: The role of the last sign-in

- **GIVEN** a person who signed in as `viewer` and later as `editor`
- **THEN** `GET /people?q=` lists them with `role: "editor"`

#### Scenario: No role

- **WHEN** a person with no role at the provider signs in
- **THEN** they are listed with `role: null`

#### Scenario: Before the migration

- **GIVEN** a `people` row written before `0018_people_role.sql`
- **THEN** it is listed with `role: null` until the person signs in again

### Requirement: The grant list names the owner's level

The answer of `GET /api/v1/dashboards/:id/grants` SHALL carry `owner` beside `mode` and `grants`: `{ principal: { kind, id, label }, role, effectiveLevel, limit? }` for the dashboard's owner, or `null` for a dashboard with no owner. `role` is the owner's stored role (`people.role` for a person, the current `api_tokens.role` for a token, `admin` for the static token), `null` when unknown. Unlike a grant's, the owner's `effectiveLevel` SHALL be the level the owner has on this dashboard by the same rule as a request, mode included (`levelOf`): `manage` for an `editor` or `admin` owner; for a `viewer` owner `view` on an open dashboard and `null` on a restricted one; `null` for a revoked or expired token or an owner with no role. `limit` SHALL be `"role"` when the owner's role keeps them below `manage` (a `viewer` owner, either mode), `"unknown_role"` for a person with a `NULL` role, `"inactive"` for a token that is revoked, expired or unknown, and absent for `manage`. The label follows the rules of grants (no email address). The `POST` answer, which is one grant, is unchanged.

#### Scenario: An editor owner

- **WHEN** an editor's own dashboard's grants are read
- **THEN** `owner` is that person with `role: "editor"`, `effectiveLevel: "manage"` and no `limit`

#### Scenario: A demoted owner

- **GIVEN** a dashboard whose owner signed in last as `viewer`
- **WHEN** an admin reads its grants while it is open, and again after restricting it
- **THEN** `owner` shows `role: "viewer"`, `limit: "role"`, `effectiveLevel: "view"` the first time and `null` the second

#### Scenario: Owner role unknown

- **GIVEN** an owner whose `people.role` is `NULL`
- **THEN** `owner` shows `role: null`, `effectiveLevel: null`, `limit: "unknown_role"`
