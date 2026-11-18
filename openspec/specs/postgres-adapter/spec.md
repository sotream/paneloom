# postgres-adapter Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

### Requirement: Connect

`createPostgresAdapter().connect(config)` SHALL accept `{ url: string, schema?: string, ca?: string }` and nothing else. `url` SHALL be a `postgres://` or `postgresql://` URL. `schema` (default `"public"`) SHALL be a string of 1 to 63 characters without NUL. `ca` SHALL be a CA certificate as "The TLS settings are explicit" says. Anything else SHALL reject with a `DataError` of code `invalid_config`, before any network access. The connection SHALL be established with a connect timeout of 10 seconds; failure to connect or to authenticate SHALL reject with code `connection_failed` within 15 seconds, and the schema SHALL be checked: a schema that does not exist or on which the role has no `USAGE` rejects with `invalid_config`. A pool of at most 4 sessions SHALL be used, so up to 4 queries run concurrently on one connection.

#### Scenario: Connects

- **WHEN** `connect({ url: READER_URL, schema: "fx" })` is called
- **THEN** it resolves to a connection with `adapterType` `"postgres"`

#### Scenario: Invalid configuration

- **WHEN** `connect` is called with `{}`, `{ url: "mysql://u:p@h/db" }`, `{ url: "not a url" }`, `{ url: READER_URL, schema: "" }`, `{ url: READER_URL, schema: "a".repeat(64) }`, `{ url: READER_URL, extra: 1 }`, `{ url: 5 }`, `{ url: READER_URL, ca: 5 }`, `{ url: READER_URL, ca: "not a certificate" }`, or `null`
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

### Requirement: Connection failures carry a reason

A `DataError` that `connect` rejects with because the connection could not be made SHALL carry `details.reason`, one of `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `certificate_untrusted`, `ssl_failed` or `other`, chosen only from the driver error's `code` and, to tell an SSL refusal from a wrong password, its text. `host_unreachable` SHALL be given for the codes `ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `ETIMEDOUT` and `ECONNRESET` and for the driver's connect timeout; `auth_failed` for the SQLSTATEs `28P01` and `28000` (unless the text says the server wants encryption) and for `42501` while connecting; `database_missing` for `3D000`; `ssl_required` for `28000` or `28P01` whose text says there is no encryption, SSL is off or SSL/TLS is required; `ssl_unsupported` for the driver's "The server does not support SSL connections"; `certificate_untrusted` for the certificate verification codes `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `CERT_NOT_YET_VALID`, `CERT_UNTRUSTED`, `CERT_REVOKED` and `ERR_TLS_CERT_ALTNAME_INVALID`; `ssl_failed` for any other TLS handshake error (`ERR_SSL_*`, `ERR_OSSL_*`, "There was an error establishing an SSL connection"); `schema_missing` for the rejection `invalid_config` that the schema check gives; `other` for everything else. The error's `code`, `message` and `sqlState` SHALL be unchanged (`connection_failed`, or `invalid_config` for the schema, or what `mapPgError` gives today, such as `permission_denied` for `42501`), `toJSON` SHALL NOT include `details`, and no part of the error, its `details` or its `message` SHALL contain the host, port, user, password, database, certificate or driver text.

#### Scenario: Each reason

- **GIVEN** a server with a role `r`, a database `d` and a schema `s`
- **WHEN** `connect` is called with a wrong password, a database that does not exist, port 1 on `127.0.0.1`, the host `nonexistent.invalid`, a schema that does not exist, and a schema the role has no `USAGE` on
- **THEN** the errors have `details.reason` `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `schema_missing` and `schema_missing`, and their `code` is `connection_failed` for the first four and `invalid_config` for the last two

#### Scenario: A server without SSL

- **GIVEN** a server without SSL and a connection that asks for TLS (`sslmode=no-verify` or `verify-full`)
- **WHEN** `connect` is called
- **THEN** the error has `details.reason` `ssl_unsupported`

#### Scenario: A certificate that is not trusted

- **GIVEN** a server with a self-signed certificate
- **WHEN** `connect` is called with `sslmode=verify-full` and no `ca`, with `ca` the certificate of another authority, and with `ca` the server's own certificate and a host the certificate does not name
- **THEN** the first two errors have `details.reason` `certificate_untrusted`, the third too, and with the right `ca` and a host it names the connection is made

#### Scenario: Synthetic errors

- **WHEN** errors with the codes and texts of the list above are classified
- **THEN** each gets its reason, an SSL refusal that is `28000` is `ssl_required` and one without the wording is `auth_failed`, each certificate code gives `certificate_untrusted`, an `ERR_SSL_*` code gives `ssl_failed`, and an unknown error is `other`

#### Scenario: Nothing leaks

- **WHEN** `connect` fails against `postgres://user-canary:pw-canary-1@host-canary.invalid:1/db-canary`
- **THEN** `JSON.stringify(error)`, `error.message` and `error.details` contain none of the five canaries

### Requirement: The TLS settings are explicit

The adapter SHALL give the driver its TLS settings as the `ssl` option of the client configuration and SHALL NOT pass the URL's query to the driver's URL parser, which would read certificate files named in it and would override an `ssl` option with its own. The URL's `sslmode` SHALL be read by the adapter: `disable` is `ssl: false`; `no-verify` is `ssl: { rejectUnauthorized: false }`; `verify-full` is `ssl: { rejectUnauthorized: true }` with the host name checked; a value stored by an earlier version, `require`, `prefer` or `verify-ca`, is `verify-full` (what the driver does today, kept in the adapter so a later driver version cannot change it); an absent value is `ssl: false` (a stored URL that has none connects as it did). `ca`, when given, SHALL be one to 256 PEM certificates (the rule of `caCertificate` in `sources-api`, checked by one function that the backend uses too) and SHALL be given to the driver as `ssl.ca`, so that the certificates are the only authorities trusted for this connection; it SHALL be refused with `invalid_config` when the mode is not `verify-full` (or its stored equivalents). The `ssl` object SHALL hold only `rejectUnauthorized` and, when given, `ca` (the driver copies the whole object into its TLS options, so a `host`, `servername`, `cert` or `key` in it would reach the handshake). The configuration SHALL have no `connectionString` key, because the driver lets a parsed connection string override an `ssl` option. An IPv6 host SHALL be given to the driver without brackets. The same settings SHALL be used by the pool and by the connection that cancels a statement. The adapter SHALL give the driver the host, port (5432 when the URL has none), user, password and database explicitly, and a password through a function that always returns a string (never `undefined`), so that the driver reads no `PG*` environment variable (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGSSLMODE`, `PGSSLROOTCERT`, `PGSSLCERT`, `PGSSLKEY` and the rest) and no `.pgpass` file: a URL without a password sends an empty one, a URL without a user or without a host, or with a percent escape that does not decode (`%zz`), rejects with `invalid_config`, a URL without a database uses the user name, as `libpq` does. A host that, percent-decoded, starts with `/` (a Unix socket) SHALL reject with `invalid_config`, and the URL's `host`, `hostaddr`, `sslrootcert`, `sslcert`, `sslkey` and `sslcrl` parameters SHALL be ignored. The adapter SHALL read no file because of anything in the URL.

#### Scenario: The modes

- **WHEN** the client configuration is built from URLs with `sslmode` `disable`, `no-verify`, `verify-full`, `require`, `prefer`, `verify-ca` and none
- **THEN** `ssl` is `false`, `{ rejectUnauthorized: false }`, `{ rejectUnauthorized: true }`, the same as `verify-full` three times, and `false`

#### Scenario: The CA is the only authority

- **GIVEN** a server whose certificate is signed by a public authority that Node trusts, and `ca` the certificate of another authority
- **WHEN** `connect` is called with `sslmode=verify-full`
- **THEN** it rejects with `details.reason` `certificate_untrusted`

#### Scenario: The CA reaches the cancelling connection

- **WHEN** the configuration of the pool and the configuration used to cancel a statement are read
- **THEN** both carry the same `ssl`

#### Scenario: Not the environment

- **GIVEN** a process with `PGPASSWORD`, `PGUSER`, `PGHOST`, `PGDATABASE`, `PGSSLMODE=disable` and `PGSSLROOTCERT=/etc/passwd`, and a fake server that records what it is sent
- **WHEN** `connect({ url: "postgres://u@127.0.0.1:<port>/db?sslmode=verify-full" })` is called
- **THEN** the server sees the user `u`, the database `db`, an SSL request, and an empty password, and never a value of the environment, and no file was read

#### Scenario: Sockets and file parameters

- **WHEN** `connect` is called with `postgres://u:p@%2Ftmp/db`, `postgres://u:p@h/db?host=/tmp`, `postgres://u:p@h/db?sslrootcert=/etc/passwd` and `postgres://:p@h/db`
- **THEN** the first and the last reject with `invalid_config` before any network access, the second connects to `h`, not to the socket, and the third reads no file

#### Scenario: The shape of the configuration

- **WHEN** the client configuration is built from `postgres://u:pw@[::1]:5432/db?sslmode=verify-full` with a `ca`, and from the same URL with `sslmode=no-verify`
- **THEN** `host` is `::1` (no brackets), the configuration has no `connectionString` key, and `ssl` has exactly the keys `rejectUnauthorized` and `ca` (the second case only `rejectUnauthorized`)

#### Scenario: A bad percent escape

- **WHEN** `connect` is called with a URL whose password holds `%zz` and with one whose user ends in a lone `%`
- **THEN** each rejects with `invalid_config` before any network access, and the password function is never given a chance to return `undefined`

#### Scenario: An IP host and the certificate

- **GIVEN** a TLS server whose self-signed certificate has only a DNS name in its subject alternative names, and a second one whose certificate has an IP address in them
- **WHEN** `connect` is called with the IP address as the host, `sslmode=verify-full` and the certificate as `ca`
- **THEN** the first rejects with `details.reason` `certificate_untrusted` and the second connects (the IPv6 address of the server too, when the test host has one)

#### Scenario: A CA with a mode that does not verify

- **WHEN** `connect` is called with a valid `ca` and `sslmode=no-verify`, and with `sslmode=disable`
- **THEN** both reject with `invalid_config`

### Requirement: Estimate

`estimate(connection, compiled, options)` of the Postgres adapter SHALL, on one pooled session in an explicit `BEGIN READ ONLY` transaction that is always rolled back, set `statement_timeout` for the transaction to `options.timeoutMs` with a bound parameter, and send exactly one statement made of the constant text `EXPLAIN (FORMAT JSON) DECLARE paneloom_cursor NO SCROLL CURSOR FOR ` followed by `compiled.sql`, with `compiled.params` as bound parameters, so that the plan is the one of the cursor `execute` declares, planned for the real parameter values. No option of `EXPLAIN` other than `FORMAT JSON` SHALL ever be sent (`ANALYZE` never): the query is planned and never executed, and no cursor is created. The text SHALL pass `assertSingleSelect` first, and `compiled` SHALL be one that `compile` produced. The answer (one `json` value, read as text and parsed, at most 1 MiB) gives `totalCost` the `Total Cost` of the top node, `planRows` its `Plan Rows`, and `heldRows` the largest `Plan Rows` among the nodes whose `Node Type` is `Sort`, `Hash`, `Materialize` or `WindowAgg`, or `Aggregate` with `Strategy` `Hashed`; with `options.nodes`, every node in plan order. A statement that fails with a timeout (`57014`) rejects with `timeout`, a client cancel with `cancelled`, `42501` with `permission_denied`, a connection failure as `execute` does; an answer that is not the expected JSON, a missing or non-finite number or an answer over 1 MiB rejects with `estimate_unavailable`. The connection SHALL stay usable after any of these.

#### Scenario: The plan of a real query

- **GIVEN** the conformance fixture and `Q_COUNT`
- **WHEN** `estimate(conn, compile(Q_COUNT), { timeoutMs: 3000 })` is called
- **THEN** it resolves with `totalCost` above 0, `planRows` `1`, `heldRows` `0` and no `nodes`, and `pg_stat_activity` and the table's statistics show no read of the table beyond the plan (a test counts `pg_stat_user_tables.seq_tup_read` before and after: unchanged)

#### Scenario: Nothing is executed

- **GIVEN** a query whose execution would show in a side channel (a table that a second session watches through `pg_stat_user_tables.seq_scan`, and a lock held by another session that a run would block on, with a statement time of 500 ms)
- **WHEN** `estimate` is called
- **THEN** it resolves in the time of planning, `seq_scan` has not changed, and no cursor exists in `pg_cursors`

#### Scenario: A limit is accounted for

- **GIVEN** a table of 100 000 rows, analysed
- **WHEN** a raw query with `limit` 10 and no `orderBy` is estimated, and the same query with `orderBy` on an unindexed column
- **THEN** the first has a `totalCost` below 10 and `heldRows` `0`, and the second has a `totalCost` of at least 10 000 and `heldRows` at least 90 000

#### Scenario: The values are used

- **GIVEN** a table of 1 000 000 rows with an index on the date column and a date-range filter
- **WHEN** the query is estimated with a range of one day and with the whole history
- **THEN** the first has a lower `totalCost` than the second (the plan is made for the bound values, not a generic one)

#### Scenario: Nodes

- **WHEN** a query that reads an indexed column and a query that reads an unindexed one are estimated with `nodes: true`
- **THEN** the first has a node of `type` `Index Scan`, `Index Only Scan` or `Bitmap Heap Scan` with `index` set, the second a node of `type` `Seq Scan`, and `relation` is set on both

#### Scenario: Not a read-only form

- **WHEN** `estimate` is called with a forged object, a copy of a `Compiled` or one that `assertSingleSelect` refuses
- **THEN** it rejects with `invalid_compiled` or `not_a_select` and no statement is sent

#### Scenario: A permission is the run's permission

- **GIVEN** a role with no `SELECT` on a table the query reads
- **WHEN** `estimate` is called
- **THEN** it rejects with `permission_denied`, as `execute` does

#### Scenario: Usable afterwards

- **GIVEN** an `estimate` that timed out, was cancelled or was refused
- **WHEN** `execute` is called on the same connection
- **THEN** it resolves

### Requirement: The guard inside execute

`execute` with `limits.guard` (and at least one of `maxCost` and `maxRows` above 0) SHALL, in the transaction it already opened and before the `DECLARE`, take a savepoint, set `statement_timeout` to `guard.explainTimeoutMs`, run the same estimate statement as `estimate` with the same `compiled.sql` and `compiled.params`, release the savepoint, and set `statement_timeout` back to `limits.timeoutMs`. When `maxCost` is above 0 and `totalCost` is above it, or `maxRows` is above 0 and `heldRows` is above it, `execute` SHALL reject with `too_expensive` without sending the `DECLARE`: `details.reason` is `rows` when the rows limit is exceeded, else `cost`, `estimated` and `limit` are the two numbers of that reason (rounded to integers), `estimatedCost` and `estimatedRows` are `totalCost` and `heldRows` rounded. A statement timeout of the estimate (`57014`) SHALL reject with `timeout`, a failure to connect as `execute` does, and `42501` with `permission_denied`. Any other failure of the estimate (another SQLSTATE, an answer that cannot be read) SHALL NOT fail the query: the savepoint is rolled back to, the query runs under its own limits, and the adapter reports the failure to the optional `limits.onGuard` callback as `{ result: "unavailable", reason }` (`reason` a SQLSTATE or one of `bad_json`, `missing_number`, `too_large`). `limits.onGuard` is also called with `{ result: "passed" }` after a passed check. A callback that throws SHALL NOT change the result. The estimate SHALL count in `durationMs`, and `execute` SHALL settle within `limits.timeoutMs + guard.explainTimeoutMs + 5000` milliseconds. A refused query leaves the connection usable and the transaction rolled back.

#### Scenario: Over the cost limit

- **GIVEN** a table of 200 000 rows, analysed, and `guard` `{ maxCost: 1000, maxRows: 0, explainTimeoutMs: 3000 }`
- **WHEN** a query that sorts the table (raw, `orderBy` on an unindexed column, `limit` 10) is executed
- **THEN** it rejects with `too_expensive`, `details.reason` `cost`, `estimated` above 1000 and `limit` `1000`, and the table's `seq_scan` count has not changed (nothing ran)

#### Scenario: Over the rows limit

- **GIVEN** the same table and `guard` `{ maxCost: 0, maxRows: 100000, explainTimeoutMs: 3000 }`
- **WHEN** the same query is executed
- **THEN** it rejects with `too_expensive`, `details.reason` `rows`, `estimated` at least 100000, `limit` `100000`

#### Scenario: A limit under the guard passes

- **GIVEN** the same guards
- **WHEN** a raw query with `limit` 10 and no `orderBy` is executed
- **THEN** it resolves with 10 rows (the plan is a short scan; the limit is already in its cost)

#### Scenario: Guard off

- **WHEN** the query of the first scenario is executed with no `guard`, and with `guard` `{ maxCost: 0, maxRows: 0, explainTimeoutMs: 3000 }`
- **THEN** both resolve, and in the second case no `EXPLAIN` was sent (the test source records its statements)

#### Scenario: Same session, same text

- **WHEN** a guarded query is executed on a source that records its statements with their session and transaction
- **THEN** the `EXPLAIN (FORMAT JSON) DECLARE ... FOR <sql>` and the `DECLARE ... FOR <sql>` have the same SQL text after the prefix and the same parameters, run in the same transaction, which is `READ ONLY`, and no statement of the pair contains `ANALYZE`

#### Scenario: The estimate times out

- **GIVEN** a lock held by another session that blocks planning of the table, and `explainTimeoutMs` 500
- **WHEN** a guarded query is executed
- **THEN** it rejects with `timeout` between 400 ms and 3000 ms after the call, and the query was not sent

#### Scenario: An unreadable estimate opens

- **GIVEN** a source whose `EXPLAIN` answers an error of another kind (a test double that fails the statement with SQLSTATE `0A000`), or a text that is not JSON
- **WHEN** a guarded query is executed
- **THEN** it resolves with its rows, `onGuard` was called with `{ result: "unavailable", reason: "0A000" }` (or `bad_json`), and the transaction was not left aborted (the `DECLARE` after the failed `EXPLAIN` worked)

#### Scenario: Nothing of the plan in the error

- **WHEN** a `too_expensive` rejection is serialised and logged
- **THEN** its message is the fixed sentence and neither it nor `details` holds a table name, an index name, a node type or the SQL

#### Scenario: Seeds and CSV never reach the defaults

- **GIVEN** the CRM, helpdesk and infra seeds of the eval harness and a CSV dataset of 1 000 000 rows and 50 MiB, and `guard` `{ maxCost: 1000000, maxRows: 5000000, explainTimeoutMs: 3000 }`
- **WHEN** every widget query of the eval cases and the heaviest query over the CSV dataset (a sorted raw table and a `count_distinct` grouped by a high-cardinality column, each with `limit` 10000) are executed
- **THEN** none is refused
