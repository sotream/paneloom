# data-package Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

### Requirement: The workspace package

The repository SHALL contain `packages/data`, a pnpm workspace package named `@paneloom/data` with `"private": true` and `"type": "module"`. Its `dependencies` SHALL be exactly `@paneloom/catalog` (`workspace:*`) and `pg` (exact version); `@types/pg` is a dev dependency. It SHALL define the scripts `lint`, `typecheck`, `test`, `test:integration` and `build`, and `pnpm check` SHALL run its unit tests without Docker or PostgreSQL. Its `exports` map SHALL have exactly three entries: `.`, `./conformance` and `./testing`.

This requirement amends `monorepo-skeleton` of the group 1 change: the workspace has six packages (the five of group 1 plus `data`), and the declared workspace dependency edges are those of group 1 plus `data -> catalog`. All other group 1 requirements apply to the new package unchanged (strict TypeScript, exact versions, scripts, no `node:` restriction applies to it).

#### Scenario: Packages

- **WHEN** `pnpm -r list --depth -1 --json` is run in a fresh clone after install
- **THEN** the workspace packages are `@paneloom/catalog`, `@paneloom/design-system`, `@paneloom/backend`, `@paneloom/frontend`, `@paneloom/evals` and `@paneloom/data` (plus the root)

#### Scenario: Declared edges

- **WHEN** the `workspace:*` dependencies of the six packages are listed
- **THEN** they are `design-system -> catalog`, `frontend -> design-system`, `evals -> catalog` and `data -> catalog`

#### Scenario: Dependencies

- **WHEN** `packages/data/package.json` is read
- **THEN** `dependencies` has exactly the keys `@paneloom/catalog` and `pg`, `pg` has an exact version, and `exports` has exactly the keys `.`, `./conformance`, `./testing`

#### Scenario: Check needs no services

- **WHEN** `pnpm check` is run with no Docker daemon and no PostgreSQL reachable
- **THEN** it exits `0`, and the unit tests of `@paneloom/data` ran

### Requirement: Public API

The entry `@paneloom/data` SHALL export these values: `createPostgresAdapter`, `postgresCapabilities`, `createAdapterRegistry`, `DataError`, `dataErrorCodes`, `defaultLimits`, `assertSingleSelect`, `toSourceSchema`, `analyzeCsv`, `loadCsv`, `dropDataset`, `sanitizeIdentifier`, `csvDefaultLimits`; and these types: `DataSourceAdapter`, `Connection`, `PostgresConnection`, `Capabilities`, `Schema`, `SchemaTable`, `SchemaColumn`, `Compiled`, `CompiledColumn`, `Limits`, `QueryResult`, `ResultColumn`, `JsonValue`, `DataErrorCode`, `IntrospectOptions`, `PostgresConfig`, `SessionInfo`, `CsvAnalysis`, `CsvColumn`, `CsvLimits`, `LoadCsvOptions`, `LoadCsvResult`. The entry `@paneloom/data/conformance` SHALL export `runConformance`, `conformanceFixture`, `injectionCorpus` and the types `ConformanceSubject`, `ConformanceReport`, `ConformanceResult`. The entry `@paneloom/data/testing` SHALL export `unsafeExecuteForTests`. No other entry SHALL export a function that accepts an SQL string, except `assertSingleSelect`, which only inspects its argument.

#### Scenario: Values exist

- **WHEN** the three entries are imported
- **THEN** every value named above is defined, and the functions among them are of type `function`

#### Scenario: No raw SQL in the main entry

- **WHEN** the value exports of `@paneloom/data` are listed
- **THEN** none of them other than `assertSingleSelect` takes an SQL string, and `unsafeExecuteForTests` is not among them

### Requirement: The adapter interface

`DataSourceAdapter<Config>` SHALL be an object with: `type` (string matching `^[a-z][a-z0-9_-]{0,31}$`), `capabilities` (`Capabilities`), `connect(config: Config): Promise<Connection>`, `introspect(connection, options?): Promise<Schema>`, `compile(spec: QuerySpec, schema: Schema): Compiled`, `execute(connection, compiled, limits): Promise<QueryResult>`. A `Connection` SHALL have `adapterType` (string) and `close(): Promise<void>`; `close` SHALL be idempotent. `Capabilities` SHALL be `{ aggregations: string[], operators: string[], buckets: string[], features: { ilike: boolean, percentile: boolean, windowFunctions: boolean } }`. `Schema` is defined in `schema-introspection`, `Compiled` in `query-compiler`, `Limits` and `QueryResult` below.

#### Scenario: The Postgres adapter has the shape

- **WHEN** `createPostgresAdapter()` is called
- **THEN** the result has `type` equal to `"postgres"`, `capabilities` equal to `postgresCapabilities`, and the functions `connect`, `introspect`, `compile`, `execute`

#### Scenario: Capabilities of the Postgres adapter

- **WHEN** `postgresCapabilities` is read
- **THEN** it equals `{ aggregations: ["count", "count_distinct", "sum", "avg", "min", "max"], operators: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"], buckets: ["hour", "day", "week", "month", "quarter", "year"], features: { ilike: true, percentile: true, windowFunctions: true } }` and is deeply frozen

#### Scenario: Close is idempotent

- **GIVEN** an open connection
- **WHEN** `close()` is called twice
- **THEN** both calls resolve, and `execute` on that connection then rejects with a `DataError` of code `connection_closed`

### Requirement: Limits and results

`Limits` SHALL be `{ timeoutMs: number, maxRows: number, signal?: AbortSignal }` with `timeoutMs` an integer from 1 to 600000 and `maxRows` an integer from 1 to 100000. `defaultLimits` SHALL equal `{ timeoutMs: 15000, maxRows: 10000 }`. Values outside the ranges, non-integers and missing fields SHALL be rejected by `execute` with a `DataError` of code `invalid_limits` before anything reaches the database. `QueryResult` SHALL be `{ columns: ResultColumn[], rows: Record<string, JsonValue>[], rowCount: number, truncated: boolean, durationMs: number }`, where `ResultColumn` is `{ alias: string, kind: "dimension" | "measure", type: "number" | "text" | "boolean" | "date" | "timestamp" | "other" }`, `rowCount` equals `rows.length`, and `JsonValue` is `null`, a string, a finite number or a boolean.

#### Scenario: Defaults

- **WHEN** `defaultLimits` is read
- **THEN** it equals `{ timeoutMs: 15000, maxRows: 10000 }`

#### Scenario: Invalid limits

- **WHEN** `execute` is called with `maxRows` `0`, `100001`, `1.5`, `"10"`, or `timeoutMs` `0`, `600001`, or with `limits` `{}` or `undefined`
- **THEN** each call rejects with a `DataError` of code `invalid_limits`

### Requirement: DataError

`DataError` SHALL extend `Error` with `name` `"DataError"`, `code` (one of `dataErrorCodes`), `message` (a single line of at most 300 characters), and optional `path` (string, a JSON Pointer), `sqlState` (a five-character PostgreSQL code) and `details` (a plain object of strings and numbers). `toJSON()` SHALL return `{ code, message }` plus `path` and `sqlState` when set. `dataErrorCodes` SHALL contain exactly: `invalid_config`, `connection_failed`, `connection_closed`, `invalid_limits`, `invalid_query`, `unknown_table`, `unknown_column`, `unknown_alias`, `duplicate_alias`, `type_mismatch`, `unsupported_capability`, `invalid_compiled`, `not_a_select`, `timeout`, `cancelled`, `permission_denied`, `read_only_violation`, `execution_failed`, `csv_empty`, `csv_too_large`, `csv_too_many_rows`, `csv_too_many_columns`, `csv_cell_too_large`, `csv_too_many_cells`, `csv_malformed`, `csv_invalid_encoding`, `invalid_dataset_id`, `dataset_exists`, `dataset_not_found`, `sandbox_is_internal_store`. A `DataError` message SHALL NOT contain a password, a connection string, a host name, SQL text or a data value.

#### Scenario: Shape

- **WHEN** a `DataError` is produced by any function (for example `compile` with an unknown table)
- **THEN** `error instanceof Error` and `error instanceof DataError` are `true`, `error.name` is `"DataError"`, `error.code` is in `dataErrorCodes`, `error.message` matches `^[^\n]{1,300}$`, and `JSON.parse(JSON.stringify(error))` has `code` and `message`

#### Scenario: Code list

- **WHEN** `dataErrorCodes` is read
- **THEN** it contains exactly the 30 codes above

### Requirement: Adapter registry

`createAdapterRegistry()` SHALL return a registry `{ register(adapter), get(type), types() }` that starts with the Postgres adapter registered. `register` SHALL throw a `DataError` of code `invalid_config` when the adapter has no valid `type`, lacks any of the five interface members, or its `type` is already registered. `get` SHALL return `undefined` for an unknown type. `types()` SHALL return the registered types in registration order.

#### Scenario: Default registry

- **WHEN** `createAdapterRegistry()` is called
- **THEN** `types()` is `["postgres"]` and `get("postgres").type` is `"postgres"`

#### Scenario: Third-party adapter

- **GIVEN** an object with `type` `"fake"`, the capabilities, and the five members
- **WHEN** it is registered
- **THEN** `types()` is `["postgres", "fake"]` and `get("fake")` returns that object

#### Scenario: Rejected registrations

- **WHEN** an adapter with `type` `"postgres"`, with `type` `"Bad Type"`, or without `execute` is registered
- **THEN** each call throws a `DataError` of code `invalid_config`, and `types()` is unchanged

### Requirement: Documentation

`docs/data-sources.md` SHALL document: how to create a read-only PostgreSQL role (the statements of `postgres-adapter`), the limits and their defaults, the value mapping, CSV rules and limits, every code of `dataErrorCodes`, and how to write an adapter and run `runConformance`.

#### Scenario: Complete

- **WHEN** `docs/data-sources.md` is read
- **THEN** it contains every value of `dataErrorCodes`, the text `runConformance`, and the words `CREATE ROLE`

### Requirement: An id-like column rule that never touches hidden columns

`@paneloom/data` SHALL provide a pure `idLikeColumns` that, given a table and the hidden column names, returns the id-like columns in schema order: a column of type `text` or `number` whose lower-cased name is `id` or `uuid`, ends with `_id`, `_uuid`, `_no`, `_num` or `_number`, or is `ticket_`, `order_` or `invoice_` followed by `ref`, `code`, `no` or `id`. The bare names `order`, `ticket` and `invoice` SHALL NOT match. It SHALL never return a column that is listed as hidden (as `column`, `table.column` or `*.column`), that the default redaction pattern matches, or that the category-values denylist matches.

#### Scenario: Names

- **WHEN** the columns are `id`, `ticket_no`, `order_number`, `customer_id`, `identity`, `valid`, `created_at`, `invoice_code`, `order`, `ticket` and `invoice`
- **THEN** the result is `id`, `ticket_no`, `order_number`, `customer_id` and `invoice_code` (the last only if its type is text or number), and `identity`, `valid`, `created_at`, `order`, `ticket` and `invoice` are not in it

#### Scenario: Hidden

- **WHEN** `ticket_no` is hidden, or a column such as `token_id` matches the default redaction pattern
- **THEN** it is not returned

### Requirement: An adapter may estimate a query

`DataSourceAdapter` SHALL have an optional function `estimate(connection, compiled, options): Promise<Estimate>`, with `options` `{ timeoutMs: number, signal?: AbortSignal, nodes?: boolean }` (`timeoutMs` an integer from 1 to 600000) and

```
Estimate = { totalCost: number, planRows: number, heldRows: number, nodes?: PlanNode[] }
PlanNode = { type: string, relation?: string, index?: string, rows: number, cost: number, depth: number }
```

All numbers SHALL be finite and not negative. `totalCost` is the database's estimated total cost of the query in its own units, `planRows` its estimated number of result rows, `heldRows` the largest estimated number of rows that one step of the plan must hold before it returns a row (a sort, a hash table, a window, a materialisation), `0` when there is none. `nodes` is present only when `options.nodes` is `true`: the plan's steps in plan order, with the nesting `depth`, the planner's step `type`, the `relation` and `index` names when the step has them, and its estimated `rows` and `cost`. `estimate` SHALL NOT execute the query, SHALL validate `compiled` as `execute` does (`invalid_compiled`, `not_a_select`), and SHALL reject with `estimate_unavailable` when the database's answer cannot be turned into an `Estimate`. The names in `nodes` SHALL stay inside the process: the backend SHALL NOT put them in an answer, a log line, an audit entry or a metric. An adapter without `estimate` is valid; `execute` then ignores `limits.guard`.

`Limits` SHALL have an optional `guard`: `{ maxCost: number, maxRows: number, explainTimeoutMs: number }`, `maxCost` and `maxRows` integers from 0 to 1000000000000 (`0` is off), `explainTimeoutMs` an integer from 1 to 10000. A `guard` that is not valid is `invalid_limits`. `Limits` SHALL also have an optional `onGuard(event)`, called by `execute` with `{ result: "passed" }` or `{ result: "unavailable", reason: string }` so that a caller can count them; an `onGuard` that throws SHALL NOT change the result. `defaultLimits` SHALL NOT have a `guard` (the guard is off unless a caller sets it). When both `maxCost` and `maxRows` are `0`, or the adapter has no `estimate`, `guard` has no effect and nothing is sent.

`dataErrorCodes` SHALL also contain `too_expensive` (the guard refused the query: `details` `{ reason: "rows" | "cost", estimated: number, limit: number, estimatedCost: number, estimatedRows: number }`) and `estimate_unavailable`. The message of both SHALL be one fixed sentence with no number, name or SQL.

#### Scenario: The shape

- **WHEN** `createPostgresAdapter()` is read
- **THEN** it has a function `estimate`, and the `Limits` and `Estimate` types are exported from `@paneloom/data`

#### Scenario: No guard by default

- **WHEN** `defaultLimits` is read
- **THEN** it equals `{ timeoutMs: 15000, maxRows: 10000 }` and has no `guard`

#### Scenario: Invalid guard

- **WHEN** `execute` is called with a `guard` whose `maxCost` is `-1`, `1.5` or `"5"`, whose `explainTimeoutMs` is `0` or `10001`, or that is not an object
- **THEN** each call rejects with `invalid_limits` before anything reaches the database

#### Scenario: An adapter without estimate

- **GIVEN** an adapter that has no `estimate`
- **WHEN** `execute` is called with a `guard`
- **THEN** the query runs as without it
### Requirement: The data package carries relations, plan scans and suggested SQL

`@paneloom/data` SHALL export, in addition to what `data-package` lists: the types `SchemaRelation` and `IndexAdvice`; `Schema.relations?: SchemaRelation[]` and `IntrospectOptions.relations?: boolean` (see `schema-introspection`); `PlanNode.fullScan?: true`, set by an adapter's `estimate` on a node that reads a table in full (Postgres: `Node Type` is `Seq Scan`; MySQL and MariaDB: `access_type` is `ALL`, a full index scan `index` is not one) and never otherwise; `Guard.nodes?: boolean` and the `nodes` of the `passed` `GuardEvent` (`{ result: "passed", nodes?: PlanNode[] }`) and of the `details` of a `too_expensive` `DataError`, present only when `guard.nodes` is `true` and then only for a plan that was read; the functions `indexAdvice` and the suggestion builders of `join-hints`; and `resolveJoins` is exported by `@paneloom/catalog`, not here.

The `Dialect` SHALL gain two optional members, `createIndex?(index: { schema: string; table: string; columns: readonly string[]; name: string }): string` and `createView?(view: { schema: string; name: string; select: string }): string`. The Postgres dialect writes `CREATE INDEX CONCURRENTLY IF NOT EXISTS <name> ON <schema>.<table> (<columns>);` preceded by the comment line `-- Run this outside a transaction block.`, and `CREATE VIEW <schema>.<name> AS <select>;`. The MySQL dialect (also for MariaDB) writes ``CREATE INDEX `<name>` ON `<schema>`.`<table>` (<columns>);`` with no `CONCURRENTLY` and no comment line of its own, and ``CREATE VIEW `<schema>`.`<name>` AS <select>;``. Every identifier is passed through the dialect's `quote`. InnoDB creates an index for every foreign key, so the relations of MySQL and MariaDB have `childIndexed` true and `indexAdvice` gives no index for them; a refusal on those sources carries the `view` suggestion only. No member of an adapter, of a `Dialect` or of this package SHALL execute either text.

`DataErrorCode` SHALL gain `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias` and `join_disabled`, each with a fixed message and the `path` of the offending value in `details`, and none whose message names a hidden column, a constraint or a table the query did not name. `CompileOptions` SHALL accept `maxJoins?: number` (an integer from 0 to 4, default 4).

#### Scenario: Nothing changes without joins

- **WHEN** `estimate` and `execute` are called for a query with no join and no `nodes` option
- **THEN** the results are equal to what they were before this change, and a `PlanNode` has no `fullScan` key unless its node reads a table in full

#### Scenario: A full scan is marked on MySQL and MariaDB

- **GIVEN** the plans recorded from MySQL 8.4, MariaDB 11.8 and MariaDB 10.11 for a joined query whose child table is read in full
- **WHEN** `estimate(..., { nodes: true })` is called
- **THEN** the child's node has `fullScan: true` and the parent read by its primary key has none

#### Scenario: A full scan is marked

- **GIVEN** a plan whose node is `Seq Scan` on `orders`, and another that is `Index Scan`
- **WHEN** `estimate(..., { nodes: true })` is called
- **THEN** the first node has `fullScan: true` and the second has none

#### Scenario: Nodes only when asked

- **WHEN** `execute` runs with `guard` and no `nodes`
- **THEN** the `passed` event and a `too_expensive` error carry no `nodes`
- **AND WHEN** `guard.nodes` is `true`
- **THEN** they carry them, and the answer of `execute` itself is unchanged

#### Scenario: Neither text can be run

- **WHEN** the package is searched for a call that sends the result of `createIndex` or `createView` to a connection, and `assertSingleSelect` is given each
- **THEN** there is none, and `assertSingleSelect` refuses both

#### Scenario: The conformance suite and the registry

- **WHEN** an adapter without `estimate`, without `relations` or without the `Dialect` members is registered
- **THEN** it still registers; a missing member means no guard, no relations and no suggestions for that adapter

### Requirement: The MySQL adapter is part of the public API

`@paneloom/data` SHALL export `createMysqlAdapter`, `mysqlCapabilities`, the type `MysqlConfig` (`{ url: string, schema?: string, ca?: string, maxConnections?: number }`) and the type `Dialect`. `createAdapterRegistry()` SHALL register the Postgres adapter and the MySQL adapter (`type` `"mysql"`), and a type that is registered twice SHALL still be `invalid_config`. `unsafeExecuteForTests` of `@paneloom/data/testing` SHALL choose its implementation by the `adapterType` of the connection it is given and SHALL reject any other connection with `invalid_config`; it SHALL remain absent from the main entry.

#### Scenario: Exports

- **WHEN** the exports of `@paneloom/data` are listed
- **THEN** they include `createMysqlAdapter`, `mysqlCapabilities`, `MysqlConfig` and `Dialect`, and none of them runs SQL text

#### Scenario: Registry

- **WHEN** `createAdapterRegistry().types()` is called
- **THEN** it is `["postgres", "mysql"]`

#### Scenario: Testing entry

- **WHEN** `unsafeExecuteForTests` is called with a Postgres connection and with a MySQL connection
- **THEN** each runs through its own adapter's session setup, and a connection of any other type is rejected

### Requirement: An optional describeSession of the adapter interface

`DataSourceAdapter` SHALL have the optional member: Promise<SessionInfo>` SHALL return at least `role`, `serverVersion`, `roleWritable`, `roleCanChangeData` and `roleCanCreate`, plus fields that are specific to the adapter; the backend SHALL use it for the account check and the Test route instead of casting a connection to a driver class; an adapter that has none SHALL be treated as one that cannot be checked and the registration of a source of its type SHALL be refused. `estimate`, the other optional member, is specified by `query-cost-guard` and this change SHALL NOT define it. The registry's check of required members SHALL stay `connect`, `introspect`, `compile`, `execute`.

#### Scenario: Through the interface

- **WHEN** the account check of the backend is run for a PostgreSQL source and a MySQL source
- **THEN** both call `adapter.describeSession(connection)` and the backend source holds no import of `PostgresConnection` or of a MySQL driver class

#### Scenario: An adapter with no describeSession

- **GIVEN** a registered adapter of a type `fake` that has no `describeSession`
- **WHEN** a source of that type is registered
- **THEN** the answer is `422` `source_role_writable` with the message of the unverifiable form, and nothing is stored

### Requirement: The introspection rules are one module

The constants and functions that decide which columns are hidden, personal-looking, sensitive or category columns, the budgets of samples, category values and distinct counts, and the resolver of the introspection options SHALL live in one module that the Postgres and the MySQL adapters import. Moving them SHALL NOT change a pattern, a constant or a result of the Postgres adapter.

#### Scenario: No change

- **WHEN** the existing tests of `hidden.test.ts`, `category-values.test.ts`, `naming.test.ts`, `id-like.test.ts` and `introspect.integration.test.ts` run after the move
- **THEN** they pass unchanged
