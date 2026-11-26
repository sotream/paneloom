## MODIFIED Requirements

### Requirement: A grant shows what it gives

Each grant in the answers of `GET` and `POST /api/v1/dashboards/:id/grants` and `GET` and `POST /api/v1/sources/:id/grants` SHALL carry `effectiveLevel` beside `level`: the level the grant gives its principal after the role ceiling of "Access grants never raise a role", computed by the same rule as a request. For a `user`, the role SHALL be the one stored in `people` (the last sign-in); for a `token`, the current `api_tokens.role`; for a `group`, there is no ceiling and `effectiveLevel` SHALL equal `level`. On a dashboard the ceiling of `viewer` is `view` and of `editor` and `admin` is `manage`; on a source every role reaches `use`. `effectiveLevel` SHALL be `null` when the grant gives nothing: a person with no role or no stored role, a person not in `people`, and a token that is revoked, expired or unknown. It SHALL NOT depend on the resource's `mode`, and it SHALL never be higher than what a request by that principal gets from the grant.

Each grant SHALL also carry `limit`, which says why `effectiveLevel` differs from `level`, and is absent when it does not: `"role"` when the role ceiling lowers the level (`effectiveLevel` is a level below `level`); `"unknown_role"` when the principal is a person whose stored role is `NULL` (no role at the last sign-in, or recorded before the role was stored), `effectiveLevel` being `null`; `"inactive"` when the principal cannot act at all (a token that is revoked, expired or unknown, a person not in `people`), `effectiveLevel` being `null`. A group never has `limit`. Each grant in the answers of `GET /api/v1/dashboards/:id/grants` and `GET /api/v1/sources/:id/grants` SHALL also carry `self: true` when it is the caller's own: a `user` grant whose id is the caller's actor id, a `token` grant whose id is the calling API token's id, or a `group` grant whose name is one of the caller's groups (the groups the request carries, `oidc-login`). On every other grant `self` SHALL be absent (never `false`), so the answer names nobody else and exposes no id that was not in it. `self` is computed from the request, not stored, and it is never present in the answer of `POST .../grants` (nobody grants to themselves or to a group they are in, so a grant written by the caller is never their own). `GET /api/v1/session` is unchanged. All three fields are read-only: a body that carries `effectiveLevel`, `limit` or `self` is `400` like any other unknown key.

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

#### Scenario: The caller's own grant

- **GIVEN** a restricted dashboard with a `manage` grant to person A, an `edit` grant to person B and a `view` grant to the group `analysts`
- **WHEN** A, who is in `analysts`, reads `GET /dashboards/{id}/grants`
- **THEN** A's grant and the `analysts` grant carry `self: true`, B's grant has no `self` key, and the answer holds no id other than the principals' ids it held before

#### Scenario: Nobody else's self

- **WHEN** an admin who holds no grant and is in no granted group reads the same list
- **THEN** no grant carries `self`

#### Scenario: A token caller

- **GIVEN** a source with a `use` grant to the `admin` API token T
- **WHEN** another `admin` token reads `GET /sources/{id}/grants`, and then T reads it
- **THEN** the first answer has no `self`, the second has `self: true` on T's grant

#### Scenario: Read-only

- **WHEN** `POST /dashboards/{id}/grants` carries `"self": true`
- **THEN** the answer is `400` and nothing is stored

### Requirement: The grant list names the owner's level

The answer of `GET /api/v1/dashboards/:id/grants` SHALL carry `owner` beside `mode` and `grants`: `{ principal: { kind, id, label }, role, effectiveLevel, limit? }` for the dashboard's owner, or `null` for a dashboard with no owner. `role` is the owner's stored role (`people.role` for a person, the current `api_tokens.role` for a token, `admin` for the static token), `null` when unknown. Unlike a grant's, the owner's `effectiveLevel` SHALL be the level the owner has on this dashboard by the same rule as a request, mode included (`levelOf`): `manage` for an `editor` or `admin` owner; for a `viewer` owner `view` on an open dashboard and `null` on a restricted one; `null` for a revoked or expired token or an owner with no role. `limit` SHALL be `"role"` when the owner's role keeps them below `manage` (a `viewer` owner, either mode), `"unknown_role"` for a person with a `NULL` role, `"inactive"` for a token that is revoked, expired or unknown, and absent for `manage`. `owner` SHALL also carry `self: true` when the caller is the owner (the same principal kind and id), and no `self` key otherwise. The label follows the rules of grants (no email address). The `POST` answer, which is one grant, is unchanged.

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

#### Scenario: The owner reads the list

- **WHEN** the owner of a dashboard reads its grants, and then an admin reads them
- **THEN** `owner` carries `self: true` in the first answer and has no `self` key in the second
