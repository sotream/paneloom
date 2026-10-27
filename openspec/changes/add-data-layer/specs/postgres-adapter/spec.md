## ADDED Requirements

Scenarios in this and the following specs use the reference environment `RE` defined in `data-testing`: a PostgreSQL 17 server, the schema `fx` with the tables `events` (12 rows) and `accounts` (2 rows) defined in `adapter-conformance`, the login role `fx_owner` (owns the fixture, can write) and the login role `fx_reader` (`USAGE` on `fx`, `SELECT` on its tables, nothing else, and no read-only setting at role level). `READER_URL` and `OWNER_URL` are the URLs of these roles. `Q_COUNT` is the query `{ "source": "x", "table": "events", "measures": [{ "agg": "count", "alias": "n" }], "dimensions": [], "filters": [], "orderBy": [], "limit": 1 }`; `Q_RAW` is `{ "source": "x", "table": "events", "measures": [], "dimensions": [{ "field": "id", "alias": "id" }], "filters": [], "orderBy": [{ "by": "id", "dir": "asc" }], "limit": 100 }`. `run(conn, spec, limits?)` means `adapter.execute(conn, adapter.compile(spec, await adapter.introspect(conn)), limits ?? defaultLimits)`.

### Requirement: Connect

`createPostgresAdapter().connect(config)` SHALL accept `{ url: string, schema?: string }` and nothing else. `url` SHALL be a `postgres://` or `postgresql://` URL. `schema` (default `"public"`) SHALL be a string of 1 to 63 characters without NUL. Anything else SHALL reject with a `DataError` of code `invalid_config`, before any network access. The connection SHALL be established with a connect timeout of 10 seconds; failure to connect or to authenticate SHALL reject with code `connection_failed` within 15 seconds, and the schema SHALL be checked: a schema that does not exist or on which the role has no `USAGE` rejects with `invalid_config`. A pool of at most 4 sessions SHALL be used, so up to 4 queries run concurrently on one connection.

#### Scenario: Connects

- **WHEN** `connect({ url: READER_URL, schema: "fx" })` is called
- **THEN** it resolves to a connection with `adapterType` `"postgres"`

#### Scenario: Invalid configuration

- **WHEN** `connect` is called with `{}`, `{ url: "mysql://u:p@h/db" }`, `{ url: "not a url" }`, `{ url: READER_URL, schema: "" }`, `{ url: READER_URL, schema: "a".repeat(64) }`, `{ url: READER_URL, extra: 1 }`, `{ url: 5 }`, or `null`
- **THEN** each call rejects with a `DataError` of code `invalid_config`

#### Scenario: Unknown schema

- **WHEN** `connect({ url: READER_URL, schema: "nope" })` is called
- **THEN** it rejects with code `invalid_config`

#### Scenario: Nothing listens

- **WHEN** `connect({ url: "postgres://u:pw-canary-1@127.0.0.1:1/db" })` is called
- **THEN** it rejects with code `connection_failed` within 15 seconds and neither `message` nor `JSON.stringify(error)` contains `pw-canary-1`, `127.0.0.1`, or `postgres://`

#### Scenario: Wrong password

- **WHEN** `connect` is called with the URL of `RE` but a wrong password `pw-canary-2`
- **THEN** it rejects with code `connection_failed` and the error text does not contain `pw-canary-2`

#### Scenario: Concurrent queries

- **GIVEN** an open connection
- **WHEN** four executions of `Q_COUNT` are started at once
- **THEN** all four resolve with `rows` `[{ "n": 12 }]`

### Requirement: Read-only session

Every session of the pool SHALL have: `default_transaction_read_only` `on`, `timezone` `UTC`, `search_path` `pg_catalog`, `application_name` `paneloom-source`, `idle_in_transaction_session_timeout` of 60 seconds. `PostgresConnection.describeSession()` SHALL return `SessionInfo`: `{ defaultTransactionReadOnly: boolean, transactionReadOnly: boolean, timezone: string, searchPath: string, applicationName: string, role: string, roleWritable: boolean, serverVersion: string }`, where `transactionReadOnly` is read inside the same kind of transaction `execute` uses. `roleWritable` SHALL be `true` if the role is a superuser, or has `CREATE` on the configured schema or on the database, or has `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on any table of the configured schema; otherwise `false`. `describeSession` SHALL be the only diagnostic API and SHALL run fixed statements only.

#### Scenario: Session settings

- **GIVEN** a connection made with `READER_URL`
- **WHEN** `describeSession()` is called
- **THEN** the result is `{ defaultTransactionReadOnly: true, transactionReadOnly: true, timezone: "UTC", searchPath: "pg_catalog", applicationName: "paneloom-source", role: "fx_reader", roleWritable: false, serverVersion: <string starting with "17"> }`

#### Scenario: Owner is reported as writable

- **GIVEN** a connection made with `OWNER_URL`
- **WHEN** `describeSession()` is called
- **THEN** `roleWritable` is `true` and `defaultTransactionReadOnly` and `transactionReadOnly` are still `true`

#### Scenario: Server sees the application name

- **GIVEN** an open connection
- **WHEN** `SELECT DISTINCT application_name FROM pg_stat_activity WHERE datname = current_database()` is run by an admin session
- **THEN** the result includes `paneloom-source`

#### Scenario: Close releases sessions

- **GIVEN** an open connection that has executed a query
- **WHEN** `close()` resolves
- **THEN** `pg_stat_activity` shows no session with `application_name` `paneloom-source` for that database

### Requirement: Execute

`execute(connection, compiled, limits)` SHALL: validate `limits` (`invalid_limits`); require that `compiled` was produced by this adapter's `compile` (otherwise reject with `invalid_compiled`); run `assertSingleSelect` on its SQL (otherwise `not_a_select`); open an explicit `BEGIN READ ONLY` transaction; set `statement_timeout` to `limits.timeoutMs` for that transaction using a bound parameter; run the one statement with its parameters; read at most `limits.maxRows + 1` rows; and always roll the transaction back. It SHALL return `QueryResult` with rows keyed by output alias in the column order of `compiled.columns`, `truncated` `true` if and only if more than `limits.maxRows` rows were available after the `QuerySpec` limit, and `durationMs` a non-negative number. It SHALL settle within `limits.timeoutMs + 5000` milliseconds. Execution that is not finished when the time limit passes, or is aborted through `limits.signal`, SHALL be cancelled on the server. After a timeout, a cancel or any error, the connection SHALL remain usable.

#### Scenario: A simple query

- **WHEN** `run(conn, Q_COUNT)` is called
- **THEN** the result equals `{ columns: [{ alias: "n", kind: "measure", type: "number" }], rows: [{ n: 12 }], rowCount: 1, truncated: false, durationMs: <number >= 0> }`

#### Scenario: Row cap

- **WHEN** `run(conn, Q_RAW, { timeoutMs: 5000, maxRows: 3 })` is called
- **THEN** `rows` is `[{ id: 1 }, { id: 2 }, { id: 3 }]`, `rowCount` is `3` and `truncated` is `true`

#### Scenario: Cap not reached

- **WHEN** `run(conn, Q_RAW, { timeoutMs: 5000, maxRows: 12 })` is called, and again with `Q_RAW` whose `limit` is `5` and `maxRows` `12`
- **THEN** the first returns 12 rows with `truncated` `false`; the second returns 5 rows with `truncated` `false`

#### Scenario: Statement timeout

- **GIVEN** another session holds an `ACCESS EXCLUSIVE` lock on `fx.events`
- **WHEN** `run(conn, Q_COUNT, { timeoutMs: 500, maxRows: 10 })` is called
- **THEN** it rejects with a `DataError` of code `timeout` between 400 ms and 3000 ms after the call, and `sqlState` `57014`

#### Scenario: Cancel

- **GIVEN** the lock of the previous scenario and an `AbortController`
- **WHEN** `run(conn, Q_COUNT, { timeoutMs: 60000, maxRows: 10, signal })` is started and `abort()` is called after 300 ms
- **THEN** it rejects with code `cancelled` within 3000 ms after the abort, and `pg_stat_activity` shows no session of the connection still running the query 2 seconds later

#### Scenario: Already aborted

- **WHEN** `run` is called with a `signal` that is already aborted
- **THEN** it rejects with code `cancelled` without sending a query

#### Scenario: Usable afterwards

- **GIVEN** the connection of the timeout and cancel scenarios and the lock released
- **WHEN** `run(conn, Q_COUNT)` is called
- **THEN** it resolves with `rows` `[{ n: 12 }]`

#### Scenario: Concurrent cancel is isolated

- **GIVEN** two executions in flight on one connection, the first blocked by the lock
- **WHEN** only the first is aborted
- **THEN** the first rejects with `cancelled`, and the second is unaffected

#### Scenario: Permission

- **GIVEN** a `Schema` introspected with `fx_owner` (so it lists `accounts`), a query over `accounts` compiled with it, and a connection made with a login role that has `USAGE` on `fx` but no `SELECT` on `fx.accounts`
- **WHEN** the compiled query is executed on that connection
- **THEN** it rejects with code `permission_denied` and `sqlState` `42501`

#### Scenario: Other database errors

- **GIVEN** a query that the database refuses at run time (an `eq` of `1.5` on the integer column `events.id`)
- **WHEN** it is executed
- **THEN** it rejects with code `execution_failed`, an `sqlState` of five characters, and a `message` that does not contain `1.5` or `events`

#### Scenario: Forged and foreign queries

- **WHEN** `execute` is called with a plain object `{ sql: "SELECT 1", params: [], columns: [] }`, with a `Compiled` copied by `{ ...compiled }`, or with a `Compiled` produced by `compile` of a different instance of `createPostgresAdapter()`
- **THEN** the first two reject with code `invalid_compiled` and the third resolves normally (any instance of the Postgres adapter accepts what any instance produced)

#### Scenario: Transactions never stay open

- **GIVEN** a series of 50 executions, some failing, some timing out
- **WHEN** `pg_stat_activity` is read
- **THEN** no session of the connection has `state` `idle in transaction` and the number of sessions of the connection is at most 4

### Requirement: Value mapping

`execute` SHALL convert values as follows: `smallint`, `integer`, `real`, `double precision`, `bigint`, `numeric` to a JavaScript number (non-finite values to `null`); `boolean` to a boolean; `date` to `YYYY-MM-DD`; `timestamp` (read as UTC) and `timestamptz` to an ISO 8601 UTC string with milliseconds and `Z`; `NULL` to `null`; every other type to its PostgreSQL text form as a string. `bigint` and `numeric` values beyond 2^53 lose precision.

#### Scenario: Fixture row

- **WHEN** `run(conn, { ...Q_RAW, dimensions: [id, amount, happened_at, ok, note] (aliases equal to the column names), orderBy: [{ by: "id", dir: "asc" }], limit: 2 })` is called
- **THEN** `rows` equals `[{ id: 1, amount: 10.5, happened_at: "2026-01-05T10:00:00.000Z", ok: true, note: "first" }, { id: 2, amount: 20, happened_at: "2026-01-20T12:30:00.000Z", ok: true, note: null }]`

#### Scenario: Wide table

- **GIVEN** the table `fx.kitchen_sink` of `schema-introspection` with one row of known values
- **WHEN** it is queried column by column
- **THEN** `smallint` `7` is `7`; `bigint` `9007199254740993` is a number; `numeric(10,2)` `1.25` is `1.25`; `real` `NaN` is `null`; `date` `2026-02-03` is `"2026-02-03"`; `timestamp` `2026-02-03 04:05:06.789` is `"2026-02-03T04:05:06.789Z"`; `timestamptz` `2026-02-03 04:05:06+02` is `"2026-02-03T02:05:06.000Z"`; `uuid` is its text; `jsonb` `{"a":1}` is `"{\"a\": 1}"`; `text[]` `{a,b}` is `"{a,b}"`; `bytea` `\xdeadbeef` is `"\\xdeadbeef"`

#### Scenario: Time zone does not leak

- **GIVEN** the role of the connection has `ALTER ROLE ... SET timezone = 'Asia/Tokyo'`
- **WHEN** a `timestamptz` column is read
- **THEN** the value is still the UTC ISO string

### Requirement: Least-privilege role guidance

`docs/data-sources.md` SHALL contain a ready-to-run PostgreSQL script that creates a login role for Paneloom with: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`, `CONNECT` on the database, `USAGE` on the schema, `SELECT` on all existing tables of the schema, `ALTER DEFAULT PRIVILEGES ... GRANT SELECT` for future tables, `ALTER ROLE ... SET default_transaction_read_only = on` and `ALTER ROLE ... SET statement_timeout`. It SHALL explain that the adapter does not rely on the role being read-only and reports `roleWritable`.

#### Scenario: The script works

- **GIVEN** a database with the fixture schema owned by `fx_owner`, and the script run with its placeholders replaced (role `fx_doc_reader`, schema `fx`)
- **WHEN** a connection is made as `fx_doc_reader` and `describeSession()` is called
- **THEN** `roleWritable` is `false`, and `run(conn, Q_COUNT)` returns `[{ n: 12 }]`

#### Scenario: The role cannot write even outside Paneloom

- **GIVEN** the same role
- **WHEN** an admin-opened session as `fx_doc_reader` runs `INSERT INTO fx.accounts VALUES (3, 'c@example.com')`, and runs `CREATE TABLE fx.t (a int)`
- **THEN** both fail (the first with `read-only transaction` or `permission denied`, the second with `permission denied`)

#### Scenario: Script statements

- **WHEN** the script in `docs/data-sources.md` is read
- **THEN** it contains `NOSUPERUSER`, `GRANT SELECT ON ALL TABLES IN SCHEMA`, `ALTER DEFAULT PRIVILEGES`, `default_transaction_read_only`, `statement_timeout`, and no `GRANT` of `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `ALL PRIVILEGES` or `CREATE`

### Requirement: No secrets in output

No error message, log line or returned value of the adapter SHALL contain the password of the connection URL, and the adapter SHALL NOT write to stdout or stderr.

#### Scenario: Silent

- **WHEN** a connection is made, queried, fails to connect once, and is closed, with a spy on `process.stdout.write` and `process.stderr.write`
- **THEN** neither is called
