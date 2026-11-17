## MODIFIED Requirements

### Requirement: A source whose role can change data is refused, one that can create tables is warned about

`POST /api/v1/sources` SHALL, after the introspection that proves the connection and before anything is stored, open one connection to the source and read `describeSession()`. When `roleCanChangeData` is `true` (the role is a superuser, has `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on a table of the schema, or is a member, direct or indirect, of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`) the answer SHALL be `422` `{ "error": "source_role_writable", "message": "This database user can change data. Use a read-only role." }`, nothing SHALL be stored, and the connection SHALL be closed. The body SHALL NOT contain the URL, the host, the user, the password or the driver's text. A failure of the check itself SHALL be `422` `source_unreachable` (with a `reason` as "Connection failures have a reason" says). When the role cannot change data but `roleCanCreate` is `true` (`CREATE` on the schema or on the database) the source SHALL be stored with the warning, and the source view SHALL carry `warnings: [{ "code": "role_can_create", "schema": <the schema> }]` in the `201` and in every later read ("A source keeps its role warnings"); without such a role the field SHALL be absent. Sources that are already stored SHALL NOT be checked again. The route `POST /api/v1/sources/test` (change `connect-postgres-structured`) SHALL apply the same check and the same refusal.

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
- **THEN** the answer is `201` and the source view has `warnings` `[{ code: "role_can_create", schema }]`; a later `GET /api/v1/sources` and `GET /api/v1/sources/:id` have the same `warnings`, also after the service is restarted

#### Scenario: A read-only role

- **WHEN** the source is posted with a role that has only `SELECT`
- **THEN** the answer is `201` without `warnings`, the list has none for it, and no session of the service is left open on the source

## ADDED Requirements

### Requirement: A source keeps its role warnings

`sources` SHALL have a nullable `jsonb` column `role_warnings` (in the migration that adds `ca_ciphertext`, see "A source stores its CA certificate" of `connect-postgres-tls-hardening`) that holds the warnings computed when the source was connected, an array of `{ "code": string, "schema": string }` (today only `role_can_create`), and `NULL` for a source without a warning, for every `csv` source and for every source stored before the column existed. The source view of a `postgres` source SHALL carry `warnings` with that array when it has at least one element, in every route that returns a source (`POST /api/v1/sources`, `GET /api/v1/sources`, `GET /api/v1/sources/:id`), and SHALL NOT carry the key otherwise. The array SHALL hold a code and a schema name only. A source is not checked again after it is stored; to refresh the warning it is registered again.

#### Scenario: Stored and returned

- **GIVEN** a source registered with a role that can create tables in `crm`
- **WHEN** `GET /api/v1/sources` and `GET /api/v1/sources/<id>` are read, also after a restart of the service
- **THEN** both have `warnings: [{ code: "role_can_create", schema: "crm" }]`, and the column holds the same array

#### Scenario: No warning

- **GIVEN** a source with a read-only role, a `csv` source and a source stored before the migration
- **WHEN** they are read
- **THEN** none has a `warnings` key, and the column is `NULL` for each
