## ADDED Requirements

### Requirement: Register a MySQL or MariaDB source

`POST /api/v1/sources` with `type: "mysql"` SHALL register a MySQL or MariaDB source. The body SHALL have `name`, `key?` and `currency?` as for a PostgreSQL source (the key derived from the name when absent, `409 source_key_taken` for a key that is sent and taken), `caCertificate?`, and the connection in exactly one of two forms (both is `400`, neither is `400`): the fields `host`, `database`, `user`, `password` (required) with `port?` (1 to 65535, default 3306) and `sslmode?`; or `url`, a `mysql://` URL. `schema` SHALL NOT be accepted for this type (`400` at `/schema`, "A MySQL or MariaDB source has no schema: the database is its schema."): the database is the schema and a source reads one database. The field limits are: `host` a name or an address without a scheme, port, path or query; `database` 1 to 64 characters; `user` 1 to 80 characters; `password` 1 to 1024 characters with no NUL; none with a control character; `database` without any of `/ ? # ; : @ & = + $ ,` and not `.` or `..`.

`sslmode` is `verify-full`, `no-verify` or `disable`, with the meaning, the default (`verify-full`, except `disable` for `localhost`, `127.0.0.1` and `::1`, and `verify-full` whenever a CA certificate is sent) and the CA certificate rules of the PostgreSQL source; `require`, `prefer`, `verify-ca` and `allow` are `400`. The resolved value is written into the stored URL. The URL form is refused (`400` at `/url`, fixed sentences) with a scheme other than `mysql` (`mariadb://` too), no user or no password, no database path, a socket host, a `#`, a percent escape that does not decode, an `sslmode` outside the three or more than one, and **any other query parameter** (the adapter reads only `sslmode`).

The server SHALL connect through the `mysql` adapter, introspect once to prove the connection and the database, detect the flavor (`mysql` or `mariadb`), check the account (`source_role_writable` and the `role_can_create` warning as in `mysql-read-only`), and store the source with its URL and CA certificate sealed exactly as for a PostgreSQL source (AES-256-GCM, additional data `<id>` and `<id>:ca`; never returned, never logged). The `201` answer and `GET /api/v1/sources` and `GET /api/v1/sources/{id}` SHALL show `type: "mysql"`, `flavor`, `hasCaCertificate` and, when the role can create, `warnings`. A failure to connect SHALL be `422 source_unreachable` with `reason` from the list of ten (the nine of the PostgreSQL source and `auth_unsupported`) and, for `auth_unsupported` when the driver named the plugin, `plugin` (a string that matches `^[A-Za-z][A-Za-z0-9_]{0,63}$`); nothing else of the connection is in an answer or a log line, and the log line of a test holds the reason and not the plugin.

#### Scenario: Register with fields

- **WHEN** `POST /api/v1/sources` is sent with `{ name: "Shop", type: "mysql", host, database, user, password }` for each CI server
- **THEN** the status is `201`, the body has `type` `"mysql"`, `key` `"shop"`, `flavor` `"mysql"` or `"mariadb"` as the server is, `hasCaCertificate` `false`, no `warnings`, and no field of the connection, and `GET /api/v1/sources` lists it

#### Scenario: Register with the URL form

- **WHEN** `{ name: "Shop", type: "mysql", url: "mysql://r:pw@host:3306/shop?sslmode=disable" }` is sent
- **THEN** the status is `201`; and with `url` and `host` together, or neither, `400` with issue paths

#### Scenario: Refusals

- **WHEN** the body has `schema: "shop"`; `url: "mariadb://..."`; `url: "postgres://..."`; a URL with no database path; a URL with `?flags=%2BLOCAL_FILES`, `?ssl=1`, `?socketPath=%2Ftmp%2Fm`, `?multipleStatements=true`, `?host=other`, `?database=other`, `?charset=latin1` or `?sslmode=require`; a `database` of 65 characters; a `user` of 81 characters; a `port` of `0` or `65536`
- **THEN** each response is `400` `invalid_request` with the path of the first problem, a fixed sentence that holds no value, and no source was stored

#### Scenario: The SSL mode

- **WHEN** a source is registered with no `sslmode` for the host `db.example.com`, for `localhost` and with a CA certificate
- **THEN** the stored mode (read from the sealed URL by the test hook) is `verify-full`, `disable` and `verify-full`; and a CA certificate with `sslmode` `disable` or `no-verify` is `400` at `/caCertificate`

#### Scenario: Unreachable, with the reason

- **WHEN** the password is wrong, the database does not exist, the port is closed, the host is `nonexistent.invalid`, TLS is requested from a server with TLS off, and the certificate is self-signed under `verify-full`
- **THEN** each response is `422` `source_unreachable` with `reason` `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `ssl_unsupported` and `certificate_untrusted`, and no response or log line contains the password, the user, the host or the URL

#### Scenario: An authentication plugin that is not supported

- **GIVEN** a server (MariaDB with an `ed25519` account, or a stand-in that answers the handshake with an auth switch to an unknown plugin `x_plugin`)
- **WHEN** `POST /api/v1/sources` and `POST /api/v1/sources/test` are sent with that account
- **THEN** both are `422` `source_unreachable` with `reason` `auth_unsupported` and `plugin` `x_plugin` (or the plugin the driver names), nothing is stored, and the answer holds no host, user, database, password or other driver text; for an error with no plugin name `plugin` is absent

#### Scenario: A role that can change data

- **WHEN** the account has `INSERT` on the database
- **THEN** the status is `422` `source_role_writable`, "This database user can change data. Use a read-only role.", and nothing is stored; a role that can only create gives `201` with `warnings: [{ "code": "role_can_create", "schema": "<database>" }]`, shown again by `GET /api/v1/sources`

#### Scenario: Stored sealed

- **WHEN** the stored row of a registered source is read
- **THEN** `config_ciphertext` starts with `v1.`, `ca_ciphertext` is `null` or starts with `v1.`, `type` is `mysql`, `flavor` is set, `pg_schema` is the database, and a ciphertext moved to another row or to the other column does not decrypt

#### Scenario: The derived key

- **WHEN** two sources named `Shop` are registered, one PostgreSQL and one MySQL
- **THEN** their keys are `shop` and `shop_2`

### Requirement: Test a MySQL or MariaDB connection

`POST /api/v1/sources/test` with `type: "mysql"` SHALL try a MySQL or MariaDB connection and store nothing, with the field form only (`url`, `name`, `key`, `currency` and `schema` are `400`), the same `host`, `port?`, `database`, `user`, `password`, `sslmode?` and `caCertificate?` rules as registration, the same answers (`200 { ok: true, tables, truncated? }`, `422 source_unreachable` with `reason`, `422 source_role_writable`), the same 20 second deadline, the same limits (`RATE_LIMIT_SOURCE_TEST`, `RATE_LIMIT_SOURCE_TEST_GLOBAL`) and the same one `info` log line with no connection detail. A body with no `type` SHALL keep meaning `postgres`. The `type` of a test SHALL be one of `postgres` and `mysql`.

#### Scenario: The reasons of a test

- **WHEN** the route is called for a wrong password, a missing database, a closed port, an unknown host, TLS against a server with TLS off, a self-signed certificate, `require_secure_transport` (MySQL) and an account with an unsupported plugin
- **THEN** the `422` bodies carry `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `ssl_unsupported`, `certificate_untrusted`, `ssl_required` and `auth_unsupported` with its `plugin`, and `OpenAPI` lists the ten values and the optional `plugin`

#### Scenario: A test

- **WHEN** the route is called for each CI server with the right fields
- **THEN** the answer is `200 { ok: true, tables: <the number of tables and views the account can read in the database> }`, and `sources` and `audit` have the same row counts before and after

#### Scenario: No type means PostgreSQL

- **WHEN** the body has the fields of a PostgreSQL source and no `type`
- **THEN** it is handled as before this change

#### Scenario: The same limits

- **WHEN** 21 tests are sent in a minute, half for each type
- **THEN** the 21st is `429` with `retry-after`, and `RATE_LIMIT_SOURCE_TEST=0` turns the per-actor limit off for both

#### Scenario: A stalled server

- **GIVEN** a TCP listener that completes the MySQL handshake and never answers
- **WHEN** the route is called
- **THEN** the answer is `422` with `reason` `other` within 21 seconds and no connection stays open

### Requirement: A source is read through the adapter of its type

The backend SHALL choose the adapter of a source by its `type` from the adapter registry for every read of the source: the schema, the suggestions, widget runs and their extra aggregates, "Copy for AI", validation of a dashboard against the live schema and the check of the account. A `csv` source SHALL use the PostgreSQL adapter, as today. `SourcePools` SHALL keep one pool per source, found by the id, whatever the type; a pool opened for a source SHALL be replaced when `type`, the sealed URL, the CA certificate, the schema or the dataset change. Nothing outside `packages/data` SHALL cast a connection to a driver-specific class: the account check and the test route SHALL call `describeSession()` through the adapter. The run response, the audit entry and the Query tab SHALL carry the SQL and parameters of the dialect that ran.

#### Scenario: A run on each type

- **GIVEN** the same dashboard (the `crm` example widget) over a PostgreSQL source and a MySQL source with the same data
- **WHEN** `POST /api/v1/dashboards/{id}/widgets/{widgetId}/run` is called for both
- **THEN** both answers have the same `columns`, `rows` and `rowCount`; `sql` has double quotes and `$1` for PostgreSQL and backticks and `?` for MySQL; and `displaySql` is laid out one clause per line for both

#### Scenario: A dashboard filter

- **WHEN** a `select`, a `multiselect` and a `date_range` filter are applied to a widget of a MySQL source
- **THEN** the rows are those the PostgreSQL source gives, the `comparison` and `dataBounds` extras are returned, and the filter's value list is read with the `distinct` and `extraRow` options

#### Scenario: Copy for AI

- **WHEN** "Copy for AI" is built for a widget of a MySQL source
- **THEN** the SQL has the parameters filled in as MySQL literals, the text holds no row and no sample value, and the schema lines list the database's tables without the hidden columns

#### Scenario: The pool

- **WHEN** ten widget runs go to one MySQL source
- **THEN** at most `SOURCE_POOL_SIZE` sessions are open at once on the server (counted from `SHOW PROCESSLIST` by an admin session), and after the source is deleted, changed or idle for 5 minutes none remain

#### Scenario: The model sees no dialect

- **WHEN** the prompt for a generation over a MySQL source and over a PostgreSQL source with the same schema is built
- **THEN** the two prompts are equal, character for character, except the source key

### Requirement: The sources table holds the new type and the flavor

A migration SHALL widen the `type` check of `sources` to `postgres`, `mysql` and `csv` and add `flavor` (nullable text, `mysql` or `mariadb`, null for the other types). It SHALL not change a stored row. An existing database upgraded to this version SHALL keep every PostgreSQL and CSV source readable and unchanged.

#### Scenario: Upgrade

- **GIVEN** a database at the previous schema version with a PostgreSQL source and a CSV source
- **WHEN** the migration runs
- **THEN** both sources are listed as before, `flavor` is `null` for both, and a MySQL source can be inserted

### Requirement: The source view says when the cost guard cannot check a source

When the deployment's cost guard is on (`QUERY_MAX_COST` or `QUERY_MAX_ESTIMATED_ROWS` is not `0`, see `query-cost-guard`) and the adapter of a source cannot estimate its queries, the source view in `POST /api/v1/sources`, `GET /api/v1/sources` and `GET /api/v1/sources/{id}` SHALL carry `capabilities: { "estimate": false }`. In every other case, including a source whose adapter can estimate and a deployment whose guard is off, `capabilities` SHALL be absent. The adapter of the type, given the stored flavor, SHALL say whether it can estimate: PostgreSQL and CSV sources can; every `mysql` source cannot until task group 5 of this change is implemented; a MariaDB source cannot if the spike of task 2.1 chose the fallback. The view SHALL carry nothing else about the plan or the server.

#### Scenario: A source the guard cannot check

- **GIVEN** `QUERY_MAX_COST` `1000000` and a MySQL source before group 5
- **WHEN** `GET /api/v1/sources` is called
- **THEN** the source has `capabilities: { "estimate": false }` and the PostgreSQL source has no `capabilities`

#### Scenario: The guard is off

- **GIVEN** `QUERY_MAX_COST` `0` and `QUERY_MAX_ESTIMATED_ROWS` `0`
- **WHEN** `GET /api/v1/sources` is called
- **THEN** no source has `capabilities`

#### Scenario: After group 5

- **WHEN** the guard is on and the MySQL source has an `estimate`
- **THEN** it has no `capabilities`, and a MariaDB source has none unless the fallback was chosen
