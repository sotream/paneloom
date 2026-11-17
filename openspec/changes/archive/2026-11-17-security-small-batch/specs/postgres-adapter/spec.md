## ADDED Requirements

### Requirement: The session says what the role can change and create

`SessionInfo` SHALL carry, besides `roleWritable` (unchanged), `roleCanChangeData` and `roleCanCreate`. `roleCanChangeData` SHALL be `true` if the role is a superuser, has `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on any table of the configured schema, or is a member (`pg_has_role(current_user, <role>, 'MEMBER')`, so direct, indirect and `NOINHERIT` memberships count) of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`; otherwise `false`. `roleCanCreate` SHALL be `true` if the role has `CREATE` on the configured schema or on the database. Both SHALL be read by the same fixed statement as `roleWritable`.

#### Scenario: The roles of the fixture

- **WHEN** `describeSession()` is called for the read-only role, a role with `CREATE` on the schema only, a role with each of `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` on one table, a member of `pg_read_server_files` through a group, a `NOINHERIT` member of `pg_write_server_files`, and a superuser
- **THEN** `roleCanChangeData` is `false`, `false`, `true` (each), `true`, `true`, `true`; `roleCanCreate` is `false`, `true`, and `roleWritable` is as before

### Requirement: A source that stops answering is given up on

No call of the adapter SHALL wait for the server without a client-side limit. `execute` SHALL destroy the socket of its session and reject with `timeout` when the server has not answered `timeoutMs` plus 5 seconds after the call started; when `limits.signal` aborts, it SHALL send the cancel as before and, if the query has not ended 2 seconds later, destroy the socket and reject with `cancelled`. `connect` SHALL give up on its check of the schema after 10 seconds (`connection_failed`); a session read (`introspect`, `describeSession`) after 60 seconds (`timeout`); the closing `ROLLBACK` of a session and the cancel request after 5 seconds. A session whose socket was destroyed SHALL NOT go back to the pool, and destroying it SHALL NOT raise an uncaught error. Connections SHALL use TCP keepalive.

#### Scenario: A query that is never answered

- **GIVEN** a source reached through a proxy that stops forwarding when the query is sent
- **WHEN** `execute` is called with `timeoutMs` 1000
- **THEN** it rejects with `timeout` after more than 1 s and less than 8 s

#### Scenario: An abort that is never confirmed

- **GIVEN** the same proxy and a signal aborted after 300 ms
- **WHEN** `execute` is called with `timeoutMs` 60000
- **THEN** it rejects with `cancelled` in less than 5 s

#### Scenario: A server that goes silent while connecting

- **GIVEN** a proxy that stops forwarding when the schema check is sent
- **WHEN** `connect` is called
- **THEN** it rejects with `connection_failed` in less than 15 s
