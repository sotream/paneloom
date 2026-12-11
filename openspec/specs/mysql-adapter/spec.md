# mysql-adapter Specification

## Purpose
TBD - created by archiving change mysql-adapter. Update Purpose after archive.

## Requirements

### Requirement: The driver and its fixed options

`@paneloom/data` SHALL depend on `mysql2` at one exact version (no range), as a dependency of `packages/data` only, and on no other MySQL or MariaDB client. The dependency SHALL have no install script that runs (the lockfile and `pnpm install --frozen-lockfile` with `allowBuilds` as it is today SHALL work with no new entry), SHALL be pure JavaScript, and SHALL pass `minimumReleaseAge`.

`createMysqlAdapter()` SHALL give the driver explicit options only and never a connection string: `host`, `port`, `user`, `password` (a string), `database`, `ssl`, `multipleStatements: false`, flags that remove `LOCAL_FILES`, no `infileStreamFactory`, `namedPlaceholders: false`, `charset` `utf8mb4`, `connectTimeout` 10000, keep-alive on, dates, large numbers and decimals returned as strings, `timezone` `Z`, and a pool of at most `maxConnections` sessions (1 to 100, default 4). It SHALL call `execute()` (server-side prepared statements) for every statement that carries a value, and `query()` only for fixed text with no values. No environment variable of the MySQL client (`MYSQL_*`) and no option file (`my.cnf`) SHALL be read.

#### Scenario: Explicit options

- **WHEN** the options handed to the driver for a URL `mysql://u:pw-canary@h:3307/shop?sslmode=no-verify` are listed (a test replaces the driver's `createPool`)
- **THEN** they hold `host` `h`, `port` `3307`, `user` `u`, `database` `shop`, `ssl` `{ rejectUnauthorized: false }`, `multipleStatements` `false`, a flags list that removes `LOCAL_FILES`, and no `uri`, no `infileStreamFactory` and no `socketPath`

#### Scenario: A URL cannot set an option

- **WHEN** `connect` is called with `mysql://u:p@h/db?flags=%2BLOCAL_FILES&multipleStatements=true&ssl=%7B%7D&socketPath=%2Ftmp%2Fm.sock&localInfile=1&charset=latin1&timezone=local`
- **THEN** it rejects with `invalid_config` before any network access, and none of the values reaches the driver

#### Scenario: No install script

- **WHEN** the production dependency tree of `@paneloom/data` is listed with its lifecycle scripts
- **THEN** no package has an `install`, `preinstall` or `postinstall` script that would run, and `pnpm install --frozen-lockfile` succeeds with the `allowBuilds` list unchanged

#### Scenario: Values only through execute

- **WHEN** the adapter is exercised with a spy on the driver for `execute`, `introspect`, `describeSession` and a failed connect
- **THEN** every call that carries a value goes through `execute()`, and `query()` is called only with fixed text and no values

### Requirement: Connect

`createMysqlAdapter().connect(config)` SHALL accept `{ url: string, schema?: string, ca?: string, maxConnections?: number }` and nothing else (any other key is `invalid_config`). `url` SHALL be a `mysql://` URL with a user, a host (a name or an address, never a socket path), an optional port (default 3306) and a database path of 1 to 64 characters; `schema` SHALL be absent or equal to the database of the URL (it is the database, see "The schema is the database"). Anything else SHALL reject with `invalid_config` before any network access. The only query parameter read from the URL SHALL be `sslmode` (`disable`, `no-verify`, `verify-full`; absent means no TLS for a stored URL; any other value or any other parameter is `invalid_config`). `ca` SHALL be accepted only with `verify-full` and SHALL be checked by `validateCaCertificate`.

The connection SHALL be established with a connect timeout of 10 seconds; failure to connect or to authenticate SHALL reject with `connection_failed` within 15 seconds, carrying `details.reason`. After connecting, the adapter SHALL detect the flavor with `SELECT VERSION()` (`mariadb` when the text contains `MariaDB`, otherwise `mysql`) and SHALL check that the database exists and is visible to the account (`information_schema.SCHEMATA`); otherwise it rejects with `invalid_config` and `details.reason` `schema_missing`. A pool of at most `maxConnections` sessions SHALL be used. The connect check SHALL be cut off after 10 seconds if the server stops answering after the handshake. The connection SHALL have `adapterType` `"mysql"` and an idempotent `close()`.

#### Scenario: Connects

- **WHEN** `connect({ url: READER_URL, schema: "fx" })` is called against each CI server
- **THEN** it resolves to a connection with `adapterType` `"mysql"`, and `describeSession().flavor` is `mysql` on MySQL and `mariadb` on MariaDB

#### Scenario: Invalid configuration

- **WHEN** `connect` is called with `{}`, `{ url: "postgres://u:p@h/db" }`, `{ url: "mariadb://u:p@h/db" }`, `{ url: "mysql://u:p@h" }`, `{ url: "mysql://u@h/db" }`, `{ url: "mysql://u:p@%2Ftmp%2Fm.sock/db" }`, `{ url: READER_URL, schema: "other" }`, `{ url: READER_URL, extra: 1 }`, `{ url: 5 }` and `null`
- **THEN** each call rejects with a `DataError` of code `invalid_config`

#### Scenario: Unknown database

- **WHEN** `connect` is called with a URL whose database does not exist, by an account that may see any name (the server's administrator)
- **THEN** it rejects with `connection_failed` and `details.reason` `database_missing`

#### Scenario: Unknown database, an account without rights

- **WHEN** `connect` is called with a URL whose database does not exist, by an account with no privilege on that name
- **THEN** it rejects with `connection_failed` and `details.reason` `auth_failed` (error 1044), on MySQL 8.4 and MariaDB 10.11 and 11.8

#### Scenario: Nothing listens

- **WHEN** `connect({ url: "mysql://u:pw-canary-1@127.0.0.1:1/db" })` is called
- **THEN** it rejects with `connection_failed` within 15 seconds and neither `message` nor `JSON.stringify(error)` contains `pw-canary-1`, `127.0.0.1` or `mysql://`

#### Scenario: A server that stops answering after the handshake

- **GIVEN** a TCP listener that completes the MySQL handshake and then never answers
- **WHEN** `connect` is called
- **THEN** it rejects within 15 seconds and no session stays open

#### Scenario: Concurrent queries

- **GIVEN** an open connection
- **WHEN** four executions of `Q_COUNT` are started at once
- **THEN** all four resolve with `rows` `[{ n: 12 }]`

### Requirement: Connection failures carry a reason

A `DataError` that `connect` rejects with because the connection could not be made SHALL carry `details.reason`, one of the ten reasons of `connectionReasons` (the list is the same for every adapter: the nine that exist plus `auth_unsupported`, which only the MySQL adapter produces), chosen only from the driver error's `code`, its `errno` and, where stated, its text. Nothing of the host, port, user, database, password, certificate or driver text SHALL be in the error, its `details` or its `message`. The mapping is:

| Source | Reason |
| --- | --- |
| Node codes `ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `ETIMEDOUT`, `ECONNRESET`, and the driver's own connect timeout | `host_unreachable` |
| `ER_ACCESS_DENIED_ERROR` (1045), `ER_DBACCESS_DENIED_ERROR` (1044), `ER_HOST_NOT_PRIVILEGED` (1130), `ER_ACCESS_DENIED_NO_PASSWORD_ERROR` (1698) | `auth_failed` |
| `ER_BAD_DB_ERROR` (1049), when the account may see the name | `database_missing` |
| The database not visible after connecting | `schema_missing` |
| `ER_SECURE_TRANSPORT_REQUIRED` (3159) | `ssl_required` |
| `HANDSHAKE_NO_SSL_SUPPORT` (the server does not announce TLS) | `ssl_unsupported` |
| `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `CERT_NOT_YET_VALID`, `CERT_UNTRUSTED`, `CERT_REVOKED`, `ERR_TLS_CERT_ALTNAME_INVALID` | `certificate_untrusted` |
| `ERR_SSL_*`, `ERR_OSSL_*` and a TLS handshake that fails otherwise | `ssl_failed` |
| `ER_PLUGIN_IS_NOT_LOADED` (1524), `ER_NOT_SUPPORTED_AUTH_MODE` (1251), and the driver's `AUTH_SWITCH_PLUGIN_ERROR` (its text: "Server requests authentication using unknown plugin <name>") | `auth_unsupported` |
| `ER_CON_COUNT_ERROR` (1040), `ER_USER_LIMIT_REACHED` (1226), `ER_HOST_IS_BLOCKED` (1129), anything not listed | `other` |

A database that does not exist is `database_missing` (1049) only for an account that can see the name. An account without a privilege on that name gets error 1044 (`ER_DBACCESS_DENIED_ERROR`) from MySQL and MariaDB, which maps to `auth_failed`: the server does not say whether such a database exists, and the adapter does not either.

For `auth_unsupported` the error SHALL also carry `details.plugin`, the name of the authentication plugin, when the driver's text names one: read from `unknown plugin <name>` and from `Plugin '<name>' is not loaded` and kept only if it matches `^[A-Za-z][A-Za-z0-9_]{0,63}$` (otherwise there is no `plugin`; error 1251 names none). Nothing else of the driver's text SHALL be kept. `connectionReasons` of `@paneloom/data` SHALL be extended with `auth_unsupported`, and the PostgreSQL adapter SHALL NOT produce it.

#### Scenario: Each reason against real servers

- **GIVEN** each CI server, an account `r`, a database `d`
- **WHEN** `connect` is called with a wrong password, a database that does not exist (by the administrator's account, which may see the name), port 1 on `127.0.0.1`, the host `nonexistent.invalid`, TLS requested against a server with TLS off, a self-signed certificate under `verify-full`, and (MySQL only) plaintext against a server with `require_secure_transport=ON`
- **THEN** the reasons are `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `ssl_unsupported`, `certificate_untrusted` and `ssl_required`

#### Scenario: Synthetic errors

- **WHEN** errors with the `code` and `errno` of every row above, and an unknown error, are classified
- **THEN** each gets the reason of its row and the unknown one gets `other`

#### Scenario: An authentication plugin the client does not implement

- **WHEN** errors for 1524 with the text "Plugin 'auth_ed25519' is not loaded", for `AUTH_SWITCH_PLUGIN_ERROR` with "Server requests authentication using unknown plugin client_ed25519", for 1251 with its fixed text, and for an unknown plugin whose name is `x; DROP` are classified
- **THEN** the reasons are all `auth_unsupported`, `details.plugin` is `auth_ed25519`, `client_ed25519`, absent and absent, and no other part of the text is kept

#### Scenario: A real account the driver cannot log in as

- **GIVEN** on MariaDB (the image has the plugin) an account created `IDENTIFIED VIA ed25519 USING PASSWORD('x')`
- **WHEN** `connect` is called with it
- **THEN** it rejects with `connection_failed`, `details.reason` `auth_unsupported` and a `details.plugin` that matches the pattern; the spike (task 2.1) records the plugin name the driver reports

#### Scenario: Nothing leaks

- **WHEN** `connect` fails against `mysql://user-canary:pw-canary-1@host-canary.invalid:1/db-canary`
- **THEN** `JSON.stringify(error)`, `error.message` and `error.details` contain none of the five canaries

### Requirement: The session is set up on every checkout

Every session taken from the pool SHALL be set up before a query runs on it: `SET SESSION TRANSACTION READ ONLY`; `SET SESSION time_zone = '+00:00'`; `SET SESSION sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'`; `SET SESSION lock_wait_timeout = <seconds>` and the statement time of the call (`max_execution_time` in milliseconds on MySQL, `max_statement_time` in seconds on MariaDB). The statements SHALL be sent together and awaited together. If any fails, the session SHALL be destroyed and the call SHALL fail (`connection_failed`, or `execution_failed` with the mapped code); no query SHALL run on a session whose setup failed. Each query SHALL run in `START TRANSACTION READ ONLY` and the transaction SHALL always end with `ROLLBACK`.

`describeSession()` SHALL be the only diagnostic API, SHALL run fixed statements only, and SHALL return `{ flavor, serverVersion, role, transactionReadOnly, timezone, sqlMode, roleWritable, roleCanChangeData, roleCanCreate }`. `transactionReadOnly` SHALL be read inside the transaction `execute` uses, from `transaction_read_only` (MySQL, MariaDB 11.1 and later) or `tx_read_only` (MariaDB before 11.1); a server that has neither variable SHALL make `describeSession()` fail. `roleWritable` is `roleCanChangeData || roleCanCreate`.

#### Scenario: Session settings

- **GIVEN** a connection made with `READER_URL` to each CI server
- **WHEN** `describeSession()` is called
- **THEN** `transactionReadOnly` is `true`, `timezone` is `+00:00`, `sqlMode` has `ONLY_FULL_GROUP_BY` and none of `ANSI_QUOTES`, `NO_BACKSLASH_ESCAPES`, `PIPES_AS_CONCAT`, `IGNORE_SPACE`, and `serverVersion` starts with the CI server's version

#### Scenario: A repaired session

- **GIVEN** a pooled session on which `SET SESSION TRANSACTION READ WRITE` and `SET SESSION sql_mode = ''` were run (through the test hook)
- **WHEN** the next `execute` runs on it
- **THEN** the setup ran again first, and a write attempted through the test hook with default options is rejected with `read_only_violation`

#### Scenario: Setup failure is fatal

- **GIVEN** a server on which `SET SESSION max_execution_time` fails (a stand-in that refuses it)
- **WHEN** `execute` is called
- **THEN** it rejects, no query reached the server, and the session is not returned to the pool

#### Scenario: No session is left in a transaction

- **WHEN** a query has run, failed, timed out and been cancelled, and then `SHOW FULL PROCESSLIST` is read by an admin session
- **THEN** no session of the connection is in a transaction or still running the query

### Requirement: Execute

`execute(connection, compiled, limits)` SHALL: validate `limits` (`invalid_limits`); require that `compiled` was produced by `compile` of a MySQL adapter in the same process (otherwise `invalid_compiled`); run `assertSingleSelect(sql, "mysql")` (otherwise `not_a_select`); require that the number of `?` outside quoted identifiers equals `params.length` (otherwise `invalid_compiled`); set up a session; run the one statement with its parameters through `execute()` (a JavaScript boolean is bound as `1` or `0`); keep the first `limits.maxRows` rows; and always roll back. It SHALL return `QueryResult` with rows keyed by output alias in the column order of `compiled.columns`, `truncated` `true` if and only if more than `limits.maxRows` rows came back, and `durationMs` a non-negative number. It SHALL settle within `limits.timeoutMs + 5000` milliseconds, whatever the server does. Execution that is not finished when the time limit passes SHALL end with `timeout`; execution aborted through `limits.signal` SHALL end with `cancelled`, within 3 seconds, and SHALL be cancelled on the server with `KILL QUERY <thread id>` from a second connection (the id is the integer the driver reports). A session that was the target of a `KILL QUERY` SHALL be destroyed, never returned to the pool. After a timeout, a cancel or any error the connection SHALL remain usable (the pool opens another session).

The rows of a result SHALL be at most `QuerySpec.limit + 1` because the compiled SQL has a `LIMIT`.

#### Scenario: A simple query

- **WHEN** `run(conn, Q_COUNT)` is called
- **THEN** the result equals `{ columns: [{ alias: "n", kind: "measure", type: "number" }], rows: [{ n: 12 }], rowCount: 1, truncated: false, durationMs: <number >= 0> }`

#### Scenario: Row cap

- **WHEN** `run(conn, Q_RAW, { timeoutMs: 5000, maxRows: 3 })` is called, and again with `maxRows` `12`, and with `Q_RAW` whose `limit` is `5` and `maxRows` `12`
- **THEN** the first returns `[{ id: 1 }, { id: 2 }, { id: 3 }]` with `truncated` `true`; the second returns 12 rows and the third 5 rows, both with `truncated` `false`

#### Scenario: Statement timeout

- **GIVEN** another session holds `LOCK TABLES events WRITE` on the fixture
- **WHEN** `run(conn, Q_COUNT, { timeoutMs: 500, maxRows: 10 })` is called
- **THEN** it rejects with `timeout` between 400 ms and 3000 ms after the call

#### Scenario: Statement timeout on a long scan

- **GIVEN** a table with enough rows that `count(DISTINCT)` over a cross of its columns runs for several seconds (a MySQL-only test table)
- **WHEN** it is run with `timeoutMs` `500`
- **THEN** it rejects with `timeout` within 3000 ms, on MySQL (error 3024) and on MariaDB (error 1969)

#### Scenario: Cancel

- **GIVEN** the lock of the timeout scenario and an `AbortController`
- **WHEN** `run(conn, Q_COUNT, { timeoutMs: 60000, maxRows: 10, signal })` is started and `abort()` is called after 300 ms
- **THEN** it rejects with `cancelled` within 3000 ms after the abort and `SHOW FULL PROCESSLIST` shows no session of the connection still running the query 2 seconds later

#### Scenario: A late kill does not hit the next query

- **GIVEN** a query that finishes just as it is aborted
- **WHEN** the abort's `KILL QUERY` arrives after the statement ended, and another query is run at once
- **THEN** the other query returns its rows (the killed session was destroyed and is not reused)

#### Scenario: A server that stops answering

- **GIVEN** a TCP listener that completes the handshake and the session setup and then never answers a query
- **WHEN** `run` is called with `timeoutMs` `500`
- **THEN** it rejects with `timeout` within 6000 ms and the session's socket is destroyed

#### Scenario: Already aborted

- **WHEN** `run` is called with a `signal` that is already aborted
- **THEN** it rejects with `cancelled` without sending a query

#### Scenario: Parameter count

- **WHEN** `execute` is called with a `Compiled` whose `sql` has two `?` and whose `params` has one value (made by the test hook that bypasses `compile`)
- **THEN** it rejects with `invalid_compiled` and nothing is sent

#### Scenario: Usable afterwards

- **GIVEN** the connection of the timeout and cancel scenarios and the lock released
- **WHEN** `run(conn, Q_COUNT)` is called
- **THEN** it resolves with `rows` `[{ n: 12 }]`

### Requirement: Execution errors

An error raised while a statement runs SHALL be mapped to a `DataError` that holds the SQLSTATE the driver reports (`sqlState`) and a fixed message, never the driver text: error 1792 and 1290 (`ER_OPTION_PREVENTS_STATEMENT`) are `read_only_violation`; 1142, 1143, 1044 and 1370 (`ER_PROCACCESS_DENIED_ERROR`) are `permission_denied`; 3024 (MySQL `max_execution_time`), 1969 (MariaDB `max_statement_time`) and 1205 (lock wait timeout) are `timeout`; 1317 (`ER_QUERY_INTERRUPTED`) is `cancelled` when the abort signal fired and `timeout` otherwise; 2013 (`CR_SERVER_LOST`), 1927 (`ER_CONNECTION_KILLED`), 1053 (`ER_SERVER_SHUTDOWN`) and the driver's lost-connection codes are `connection_failed`; every other error is `execution_failed`.

#### Scenario: Mapping

- **WHEN** synthetic errors with each code above are mapped
- **THEN** each gets its `DataError` code and SQLSTATE, and no message contains the driver's text

#### Scenario: A write is a violation, not a failure

- **GIVEN** a connection made with an account that may write (the fixture owner)
- **WHEN** an `INSERT` is sent through the test hook with default options
- **THEN** it rejects with `read_only_violation` and `sqlState` `25006`, and `accounts` still has 2 rows

### Requirement: Capabilities

`mysqlCapabilities` SHALL be deeply frozen and equal to `{ aggregations: ["count", "count_distinct", "sum", "avg", "min", "max"], operators: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"], buckets: ["hour", "day", "week", "month", "quarter", "year"], features: { ilike: true, percentile: false, windowFunctions: true } }`. Its `aggregations`, `operators` and `buckets` SHALL equal those of `postgresCapabilities`, so that the text of the model prompt does not depend on the source type. `createMysqlAdapter({ capabilities })` SHALL accept a subset as `createPostgresAdapter` does and reject anything else with `invalid_config`.

#### Scenario: The prompt does not change

- **WHEN** `describeCatalog(mysqlCapabilities)` and `describeCatalog(postgresCapabilities)` are compared
- **THEN** the two texts are equal

### Requirement: Values are mapped by the logical type of the result column

The adapter SHALL turn driver values into `JsonValue` by the `type` of each column of `compiled.columns`, not by the driver's own conversion: `number` is `Number(value)` and a non-finite result is `null`; `boolean` is `value !== 0` (and `null` for `NULL`); `date` is `YYYY-MM-DD` and the zero date `0000-00-00` is `null`; `timestamp` is an ISO 8601 UTC string with milliseconds and `Z` (a `DATETIME` and a `TIMESTAMP` are both read in UTC); `text` is the string; any other value is its text form (a JSON value is its JSON text, a binary value is `0x` followed by at most 64 bytes of hex); `NULL` is `null`. A date bucket is a `timestamp`.

#### Scenario: Fixture types

- **WHEN** the query of the conformance check `execute.types` runs on each CI server
- **THEN** the rows are `{ id: 1, amount: 10.5, happened_at: "2026-01-05T10:00:00.000Z", ok: true, note: "first" }` and `{ id: 2, amount: 20, happened_at: "2026-01-20T12:30:00.000Z", ok: true, note: null }` and the column types are `number`, `number`, `timestamp`, `boolean`, `text`

#### Scenario: Wide numbers and decimals

- **GIVEN** a MySQL-only table with `big bigint`, `dec decimal(30,10)`, `d date`, `dt datetime(3)`, `ts timestamp`, `j json` (MySQL) or `j longtext` (MariaDB), `b blob`, `z date` holding `0000-00-00` where the server allows it
- **WHEN** one row is read
- **THEN** numbers are JavaScript numbers (beyond 2^53 they lose precision, which the docs state), `d` is `YYYY-MM-DD`, `dt` has three millisecond digits and `Z`, `ts` is the UTC instant whatever the server's global time zone is, `j` is text, `b` is `0x...`, and `z` is `null`

#### Scenario: Boolean

- **GIVEN** columns `a boolean`, `b tinyint(1)` holding `5`, and `c tinyint(4)`
- **WHEN** they are introspected and read
- **THEN** `a` and `b` are `boolean` (`b` reads as `true`) and `c` is `number`

### Requirement: No secrets in output

No `DataError` raised by the MySQL adapter, no log line of the adapter and no `describeSession()` result SHALL contain the password, the user, the host, the database, the URL, a certificate or a part of the driver's error text. The password SHALL NOT be kept in any structure after the pool options are built other than the pool options themselves.

#### Scenario: Canaries

- **WHEN** every failure above (connect, timeout, cancel, mapped execution errors) is produced with canary values in the URL
- **THEN** `JSON.stringify` of each error and its message contain no canary

### Requirement: A hostile server cannot read a file of the client

A MySQL server that answers a statement with a request for a local file (`LOAD DATA LOCAL INFILE`) SHALL NOT make the client read or send any file. The `LOCAL_FILES` client flag SHALL be removed from the driver's flags, no `infileStreamFactory` SHALL be set anywhere, and the adapter SHALL work against a server that has `local_infile` on.

#### Scenario: A server asks for a file

- **GIVEN** a test server (in-process, in `packages/data/test`) that completes the handshake and the session setup, and answers the first query with a local-file request packet naming a file that the test created and whose content is a canary
- **WHEN** `execute` is called against it
- **THEN** the call fails with a `DataError`, the test server received no byte of the file, and a read of the file system by the test process (a spy on `fs`) shows no open of it

#### Scenario: The flag is off against a real server

- **GIVEN** a CI server started with `--local-infile=1`
- **WHEN** the connection's `CLIENT_LOCAL_FILES` capability is read from the server's `performance_schema` or processlist (or, if the server does not show it, the handshake response of the driver is captured)
- **THEN** the flag is not set

### Requirement: Key retrieval without TLS only on loopback

The adapter SHALL give the driver `allowPublicKeyRetrieval: true` only when no TLS is used (`sslmode` `disable` or absent) and the host is exactly `localhost`, `127.0.0.1` or `::1`. For every other host without TLS, and for every TLS mode, the option SHALL be absent. The driver's `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` SHALL map to the reason `ssl_required`, and no message SHALL hold the password.

#### Scenario: Loopback without TLS connects

- **WHEN** the options handed to the driver for `mysql://u:pw-canary@127.0.0.1/db?sslmode=disable` are listed
- **THEN** they hold `allowPublicKeyRetrieval` `true`

#### Scenario: A remote host without TLS gets a clear error

- **WHEN** the options for `mysql://u:pw-canary@db.example.com/db?sslmode=disable` are listed, and the driver fails with `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`
- **THEN** there is no `allowPublicKeyRetrieval`, and `connect` rejects with `connection_failed` and the reason `ssl_required`, with no password in the error

#### Scenario: TLS is unchanged

- **WHEN** the options for `sslmode` `no-verify` or `verify-full` are listed, on any host
- **THEN** there is no `allowPublicKeyRetrieval`
