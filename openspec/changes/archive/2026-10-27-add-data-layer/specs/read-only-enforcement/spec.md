## ADDED Requirements

Spec section 6 requires read-only to be enforced in more than one place. This capability lists the layers and the scenarios that prove each one on its own and all of them together. Scenarios use the reference environment `RE` (see `postgres-adapter`, `data-testing`) and `unsafeExecuteForTests(connection, sql, params?, options?)` from `@paneloom/data/testing`, which runs one statement through the adapter's real connection setup: it opens an explicit transaction (`BEGIN READ ONLY`, or `BEGIN READ WRITE` when `options.readOnlyTransaction` is `false`, which overrides the session default), always rolls back unless `options.commit` is `true`, uses the extended protocol, and returns `{ rows, rowCount }` or rejects with a `DataError` (`read_only_violation` for SQLSTATE `25006`, `permission_denied` for `42501`, `execution_failed` otherwise). It does not run the compiler or `assertSingleSelect`.

### Requirement: Layer 1, the query language has no write

No value of a `QuerySpec` SHALL make `compile` produce anything but one `SELECT`. All entries of `injectionCorpus` whose id starts with `w-`, `k-`, `g-`, `p-` or `s-` SHALL be rejected by `compile` as `injectionCorpus` states, and `compile` SHALL accept only the aggregations, operators and buckets of its capabilities.

#### Scenario: Write forms are rejected

- **WHEN** `compile` is called with measures whose `agg` is each of `delete`, `insert`, `update`, `drop`, `truncate`, `create`, `alter`, `grant`, `copy`, `call`, `do`, and with filter `op`s `delete` and `update`
- **THEN** every call throws a `DataError` of code `invalid_query`

#### Scenario: Nothing else is produced

- **WHEN** every query of the `query-compiler` spec that compiles is compiled
- **THEN** for each, `sql` (read outside double-quoted identifiers) starts with `SELECT` and contains none of the words `INSERT`, `UPDATE`, `DELETE`, `DROP`, `CREATE`, `ALTER`, `TRUNCATE`, `GRANT`, `COPY`, `INTO`, `CALL`

### Requirement: Layer 2, only compiled queries are executed

`execute` SHALL accept only a `Compiled` object produced by `compile` of a Postgres adapter in the same process. Copies, spreads, JSON round-trips, objects created with `Object.create(compiled)`, proxies of a `Compiled` and hand-made objects SHALL be rejected with `invalid_compiled`, before any statement reaches the database.

#### Scenario: Forgeries

- **GIVEN** a valid `compiled`
- **WHEN** `execute` is called with `{ ...compiled }`, `{ ...compiled, sql: "DELETE FROM fx.accounts" }`, `JSON.parse(JSON.stringify(compiled))`, `Object.create(compiled)`, `new Proxy(compiled, {})`, and `{ sql: "DELETE FROM fx.accounts", params: [], columns: [] }`
- **THEN** each rejects with `invalid_compiled`

#### Scenario: Nothing reached the database

- **GIVEN** `pg_stat_database.xact_rollback + xact_commit` of the fixture database read before and after, with no other connections active
- **WHEN** the six forgeries are executed
- **THEN** the counter did not change because of them

#### Scenario: Data intact

- **WHEN** the forgeries have been tried
- **THEN** `fx.accounts` still has 2 rows

### Requirement: Layer 3, the SQL text check

`execute` SHALL call `assertSingleSelect` on `compiled.sql` before it sends anything. The check itself is specified in `query-compiler`.

#### Scenario: The check is the allow-list

- **WHEN** the rejected strings of the `query-compiler` scenario "Rejected" are passed to `assertSingleSelect`
- **THEN** all throw `not_a_select`; and the SQL of every compiled example passes

### Requirement: Layer 4, the session and the transaction

Every session SHALL have `default_transaction_read_only = on` and every query SHALL run in an explicit read-only transaction. Statements that try to write, to leave the read-only mode or to end the transaction SHALL fail or have no lasting effect.

#### Scenario: Writes inside the transaction

- **GIVEN** a connection made with `OWNER_URL` (a role that may write)
- **WHEN** `unsafeExecuteForTests` runs each of: `INSERT INTO fx.accounts VALUES (3, 'c@example.com')`, `UPDATE fx.accounts SET email = 'z'`, `DELETE FROM fx.accounts`, `TRUNCATE fx.accounts`, `CREATE TABLE fx.t (a int)`, `DROP TABLE fx.accounts`, `ALTER TABLE fx.accounts ADD COLUMN c int`, `SELECT nextval('fx.some_seq')` (a sequence that exists)
- **THEN** each rejects with a `DataError` of code `read_only_violation` and `sqlState` `25006`, and the fixture is unchanged

#### Scenario: Leaving read-only mode

- **WHEN** `unsafeExecuteForTests` is called (each call is its own transaction) with `SET TRANSACTION READ WRITE`; then with `SET SESSION default_transaction_read_only = off`; then with `INSERT INTO fx.accounts VALUES (3, 'c@example.com')`
- **THEN** the first rejects with `read_only_violation`; the second has no lasting effect, so `describeSession()` afterwards reports `defaultTransactionReadOnly` `true`; and the insert is rejected with `read_only_violation`

#### Scenario: Ending the transaction

- **WHEN** `unsafeExecuteForTests` runs `COMMIT`, and `ROLLBACK`
- **THEN** whatever the outcome, the connection is usable afterwards (`describeSession()` resolves with `transactionReadOnly` `true`) and no session is left `idle in transaction`

#### Scenario: Several statements

- **WHEN** `unsafeExecuteForTests` runs `SELECT 1; DELETE FROM fx.accounts`
- **THEN** it rejects with `execution_failed` and `fx.accounts` has 2 rows

#### Scenario: Proof that the harness can write when the layers are off

- **GIVEN** a scratch table `fx.scratch (a int)` owned by `fx_owner`
- **WHEN** `unsafeExecuteForTests(ownerConn, "INSERT INTO fx.scratch VALUES (1)", [], { readOnlyTransaction: false, commit: true })` is run, and then the same without options
- **THEN** the first succeeds with `rowCount` `1` and the second rejects with `read_only_violation`

#### Scenario: A writer account does not make the adapter write

- **GIVEN** an adapter connection made with `WRITER_URL` or `OWNER_URL`
- **WHEN** `describeSession()` is called, and a write is attempted through `unsafeExecuteForTests` with default options
- **THEN** `roleWritable` is `true`, `defaultTransactionReadOnly` and `transactionReadOnly` are `true`, and the write is rejected with `read_only_violation`

### Requirement: Layer 5, the database role

A role that has only `SELECT` SHALL be unable to write even if every other layer were absent, and the adapter SHALL tell the caller when its role could write.

#### Scenario: The read-only role refuses on its own

- **GIVEN** a connection made with `READER_URL`
- **WHEN** `unsafeExecuteForTests(conn, "INSERT INTO fx.accounts VALUES (3, 'c@example.com')", [], { readOnlyTransaction: false, commit: true })` is run, and likewise `UPDATE`, `DELETE`, `TRUNCATE` on `fx.accounts` and `CREATE TABLE fx.t (a int)`
- **THEN** each rejects with a `DataError` of code `permission_denied` and `sqlState` `42501`, and the fixture is unchanged

#### Scenario: The role is reported

- **WHEN** `describeSession()` is called for `READER_URL` and for `OWNER_URL`
- **THEN** `roleWritable` is `false` and `true`

#### Scenario: Superuser

- **GIVEN** a superuser role
- **WHEN** `describeSession()` is called
- **THEN** `roleWritable` is `true`, and writes through `unsafeExecuteForTests` with default options are still rejected with `read_only_violation`

### Requirement: The surface

The only way to run SQL text on a connection SHALL be `unsafeExecuteForTests`, exported from the separate entry `@paneloom/data/testing`; documentation SHALL state that it is for tests only. The CSV loader's writer connection SHALL be created inside `loadCsv` and `dropDataset` and never be exposed, and SHALL NOT be reachable through an adapter.

#### Scenario: Entries

- **WHEN** the exports of `@paneloom/data` and `@paneloom/data/conformance` are listed
- **THEN** none of them executes SQL text (`assertSingleSelect` only inspects it), and `unsafeExecuteForTests` appears only in `@paneloom/data/testing`

#### Scenario: Adapter config has no writer

- **WHEN** `connect` is called with a `{ url, schema, writerUrl: "..." }`
- **THEN** it rejects with `invalid_config`

#### Scenario: Documented

- **WHEN** `docs/data-sources.md` is read
- **THEN** it has a section on read-only enforcement that lists the five layers and says that `unsafeExecuteForTests` is for tests only
