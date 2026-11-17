## ADDED Requirements

### Requirement: A source whose role can change data is refused, one that can create tables is warned about

`POST /api/v1/sources` SHALL, after the introspection that proves the connection and before anything is stored, open one connection to the source and read `describeSession()`. When `roleCanChangeData` is `true` (the role is a superuser, has `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on a table of the schema, or is a member, direct or indirect, of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`) the answer SHALL be `422` `{ "error": "source_role_writable", "message": "This database user can change data. Use a read-only role." }`, nothing SHALL be stored, and the connection SHALL be closed. The body SHALL NOT contain the URL, the host, the user, the password or the driver's text. A failure of the check itself SHALL be `422` `source_unreachable`. When the role cannot change data but `roleCanCreate` is `true` (`CREATE` on the schema or on the database) the source SHALL be stored and the `201` source view SHALL carry `warnings: [{ "code": "role_can_create", "schema": <the schema> }]`; without such a role the field SHALL be absent. The warning is computed when the source is connected and returned in that answer only: it is not stored, and `GET /api/v1/sources` and `GET /api/v1/sources/:id` do not carry it (see design). Sources that are already stored SHALL NOT be checked again. The route `POST /api/v1/sources/test` (change `connect-postgres-structured`) SHALL apply the same check and the same refusal.

#### Scenario: A role with a write privilege

- **GIVEN** a role with `INSERT` on a table of the schema, and likewise one with `UPDATE`, `DELETE` and `TRUNCATE`
- **WHEN** the source is posted with its URL
- **THEN** each answer is `422` `source_role_writable` with the message above, the body contains neither the password nor the role name, and no source was added

#### Scenario: A superuser

- **WHEN** the source is posted with a superuser's URL
- **THEN** the answer is `422` `source_role_writable`

#### Scenario: A member of a server-file role

- **GIVEN** a role that has no write privilege and is a member of `pg_read_server_files` (directly, or through a group it inherits from, or with `NOINHERIT`)
- **WHEN** the source is posted
- **THEN** the answer is `422` `source_role_writable`

#### Scenario: A role that can only create

- **GIVEN** a role with `SELECT` on the schema's tables and `CREATE` on the schema
- **WHEN** the source is posted
- **THEN** the answer is `201`, the source view has `warnings` `[{ code: "role_can_create", schema }]`, and a later `GET /api/v1/sources` has no `warnings`

#### Scenario: A read-only role

- **WHEN** the source is posted with a role that has only `SELECT`
- **THEN** the answer is `201` without `warnings` and no session of the service is left open on the source
