## ADDED Requirements

### Requirement: A source whose role can change data is refused

`POST /api/v1/sources` SHALL, after the introspection that proves the connection and before anything is stored, open one connection to the source and read `describeSession().roleWritable`. When it is `true` (a superuser, `CREATE` on the schema or the database, or a write privilege on a table of the schema) the answer SHALL be `422` `{ "error": "source_role_writable", "message": "This database user can change data. Use a read-only role." }`, nothing SHALL be stored, and the connection SHALL be closed. The body SHALL NOT contain the URL, the host, the user, the password or the driver's text. A failure of the check itself SHALL be `422` `source_unreachable`. Sources that are already stored SHALL NOT be checked again. The route `POST /api/v1/sources/test` (change `connect-postgres-structured`) SHALL apply the same check and the same answer.

#### Scenario: A role with a write privilege

- **GIVEN** a role with `INSERT` on a table of the schema
- **WHEN** the source is posted with its URL
- **THEN** the answer is `422` `source_role_writable` with the message above, the body contains neither the password nor the role name, and no source was added

#### Scenario: A superuser

- **WHEN** the source is posted with a superuser's URL
- **THEN** the answer is `422` `source_role_writable`

#### Scenario: A read-only role

- **WHEN** the source is posted with a role that has only `SELECT`
- **THEN** the answer is `201` and no session of the service is left open on the source
