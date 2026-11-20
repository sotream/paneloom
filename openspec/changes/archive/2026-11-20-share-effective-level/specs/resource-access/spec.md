## ADDED Requirements

### Requirement: A grant shows what it gives

Each grant in the answers of `GET` and `POST /api/v1/dashboards/:id/grants` and `GET` and `POST /api/v1/sources/:id/grants` SHALL carry `effectiveLevel` beside `level`: the level the grant gives its principal after the role ceiling of "Access grants never raise a role", computed by the same rule as a request. For a `user`, the role SHALL be the one stored in `people` (the last sign-in); for a `token`, the current `api_tokens.role`; for a `group`, there is no ceiling and `effectiveLevel` SHALL equal `level`. On a dashboard the ceiling of `viewer` is `view` and of `editor` and `admin` is `manage`; on a source every role reaches `use`. `effectiveLevel` SHALL be `null` when the grant gives nothing: a person with no role or no stored role, a person not in `people`, and a token that is revoked, expired or unknown. It SHALL NOT depend on the resource's `mode`. The field is read-only: a body that carries it is `400` like any other unknown key.

#### Scenario: A viewer's edit grant

- **GIVEN** a restricted dashboard and a person whose last sign-in had the role `viewer`
- **WHEN** a manager grants them `edit` and reads `GET /dashboards/{id}/grants`
- **THEN** the `POST` answer and the list both show `level: "edit"`, `effectiveLevel: "view"`

#### Scenario: An editor's grant is unchanged

- **WHEN** a person whose last role is `editor` holds `manage`
- **THEN** the grant shows `level: "manage"`, `effectiveLevel: "manage"`

#### Scenario: Unknown role

- **GIVEN** a person recorded in `people` with no role
- **THEN** their grant shows `effectiveLevel: null`

#### Scenario: A token

- **GIVEN** a grant of `manage` to a token of role `viewer`, and one to a revoked token
- **THEN** the first shows `effectiveLevel: "view"`, the second `effectiveLevel: null`

#### Scenario: A group

- **WHEN** a group holds `edit`
- **THEN** its grant shows `effectiveLevel: "edit"`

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
