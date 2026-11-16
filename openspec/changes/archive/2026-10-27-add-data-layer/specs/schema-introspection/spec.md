## ADDED Requirements

### Requirement: Schema shape

`introspect(connection, options?)` SHALL return `Schema`: `{ namespace: string, tables: SchemaTable[], truncated: boolean }`, where `SchemaTable` is `{ name: string, kind: "table" | "view" | "materialized_view", columns: SchemaColumn[] }` and `SchemaColumn` is `{ name: string, type: "number" | "text" | "boolean" | "date" | "timestamp" | "other", nativeType: string, nullable: boolean, samples?: (string | number | boolean)[], redacted?: true }`. `namespace` is the configured schema. Tables are sorted by name in byte order (as `COLLATE "C"`); columns are in table order. Only relations of the namespace that the role may `SELECT` are listed (tables, partitioned tables, views, materialized views; not foreign tables, not other namespaces), and only columns on which the role has `SELECT`. At most 500 tables and, per table, 200 columns are returned; if anything was left out, `truncated` is `true`. `nativeType` is the PostgreSQL type as `format_type` prints it. `nullable` is `false` for columns declared `NOT NULL`, `true` otherwise (always `true` for view columns).

#### Scenario: The fixture

- **GIVEN** a connection made with `READER_URL` and schema `fx`
- **WHEN** `introspect(conn)` is called
- **THEN** the result equals `{ namespace: "fx", truncated: false, tables: [{ name: "accounts", kind: "table", columns: [{ name: "id", type: "number", nativeType: "integer", nullable: false }, { name: "email", type: "text", nativeType: "text", nullable: false }] }, { name: "events", kind: "table", columns: [{ name: "id", type: "number", nativeType: "integer", nullable: false }, { name: "kind", type: "text", nativeType: "text", nullable: false }, { name: "amount", type: "number", nativeType: "numeric(12,2)", nullable: false }, { name: "happened_at", type: "timestamp", nativeType: "timestamp with time zone", nullable: false }, { name: "ok", type: "boolean", nativeType: "boolean", nullable: false }, { name: "note", type: "text", nativeType: "text", nullable: true }] }] }`

#### Scenario: Views

- **GIVEN** `fx` also has the view `recent_events` (`SELECT id, kind FROM fx.events WHERE id > 6`) and the materialized view `kind_counts` (`SELECT kind, count(*) AS n FROM fx.events GROUP BY kind`), both readable by the role
- **WHEN** `introspect(conn)` is called
- **THEN** `recent_events` has `kind` `"view"` and columns `id`, `kind`; `kind_counts` has `kind` `"materialized_view"` and columns `kind` (`text`) and `n` (`number`, `nativeType` `bigint`); names are in byte order

#### Scenario: Privileges are respected

- **GIVEN** `fx_reader` has `SELECT` on `fx.events` only for the columns `id` and `kind`, and no privilege on `fx.accounts`
- **WHEN** `introspect(conn)` is called
- **THEN** the only table is `events` and its columns are `id` and `kind`

#### Scenario: Other namespaces and foreign tables

- **GIVEN** a second schema `other` with a readable table, and a foreign table in `fx`
- **WHEN** `introspect` is called on a connection configured with schema `fx`
- **THEN** neither the table of `other` nor the foreign table is listed

#### Scenario: Large schemas are cut

- **GIVEN** a schema with 501 tables and a table with 201 columns
- **WHEN** `introspect` is called
- **THEN** `tables.length` is `500`, no table has more than 200 columns, and `truncated` is `true`

#### Scenario: Read-only and bounded

- **WHEN** `introspect` runs against a table that another session has locked with `ACCESS EXCLUSIVE`
- **THEN** introspection of the catalog still completes within 10 seconds (it reads `pg_catalog`, not the user tables) unless samples are requested, and it opens no write transaction

### Requirement: Type mapping

The logical `type` SHALL be: `number` for `smallint`, `integer`, `bigint`, `real`, `double precision`, `numeric`; `text` for `text`, `character varying`, `character`, `name`, `uuid`, and enum types; `boolean` for `boolean`; `date` for `date`; `timestamp` for `timestamp without time zone` and `timestamp with time zone`; `other` for everything else (including `money`, `time`, `interval`, `json`, `jsonb`, `bytea`, arrays, `inet`, ranges, composite types). A domain SHALL map as its base type.

#### Scenario: Table of types

- **GIVEN** `fx.kitchen_sink` with columns `c_smallint smallint, c_bigint bigint, c_real real, c_double double precision, c_numeric numeric(10,2), c_money money, c_varchar varchar(20), c_char char(3), c_uuid uuid, c_date date, c_ts timestamp, c_tstz timestamptz, c_time time, c_interval interval, c_bool boolean, c_json json, c_jsonb jsonb, c_bytea bytea, c_arr text[], c_inet inet, c_mood mood, c_posint posint` (`mood` an enum, `posint` a domain over `integer`)
- **WHEN** `introspect(conn)` is called
- **THEN** the types are, in column order: `number`, `number`, `number`, `number`, `number`, `other`, `text`, `text`, `text`, `date`, `timestamp`, `timestamp`, `other`, `other`, `boolean`, `other`, `other`, `other`, `other`, `other`, `text`, `number`; and `c_varchar` has `nativeType` `character varying(20)`, `c_char` `character(3)`, `c_tstz` `timestamp with time zone`

### Requirement: Sample values

`options` SHALL accept `{ samples?: number, redactColumns?: string[], redactDefaults?: boolean }` and nothing else; anything else (an unknown key, `samples` that is not an integer from 0 to 10) SHALL reject with a `DataError` of code `invalid_config`. With `samples` absent or `0` no `samples` key appears anywhere in the result. With `samples: n`, each column of type `number`, `text`, `boolean`, `date` or `timestamp` gets `samples`: at most `n` distinct non-null values taken from the first 1000 non-null rows of the column (in no promised order), mapped like query results, with strings cut to 100 characters; a column with no non-null values gets no `samples` key. Columns of type `other` never get samples. A column is redacted, gets `redacted: true` and no `samples`, if its `"table.column"` or `"*.column"` appears in `redactColumns`, or, unless `redactDefaults` is `false`, if its name matches the case-insensitive pattern `pass(word)?|passwd|secret|token|api[_-]?key|ssn|card|cvv|iban|private[_-]?key`. Sampling SHALL use the same read-only transaction and a timeout of 10 seconds per column, and values SHALL only ever be read, never logged.

#### Scenario: Off by default

- **WHEN** `introspect(conn)` and `introspect(conn, { samples: 0 })` are called
- **THEN** no column in either result has a `samples` key

#### Scenario: Samples

- **WHEN** `introspect(conn, { samples: 3 })` is called on the fixture
- **THEN** `events.kind` has `samples` of length 3 whose members are distinct and a subset of `["signup", "purchase", "refund"]`; `events.ok` has `samples` of length 2 (a subset of `[true, false]`); `events.amount` has 3 distinct numbers from the fixture; `events.happened_at` has 3 distinct ISO strings; `events.note` has at most 3 strings and no `null`; `accounts.email` has 2 strings

#### Scenario: Only the first thousand rows are read

- **GIVEN** a table `big(v integer)` with 5000 rows, where only rows after the first 1000 have `v > 1000`
- **WHEN** `introspect(conn, { samples: 10 })` is called
- **THEN** every sample of `big.v` is at most `1000`

#### Scenario: Long strings

- **GIVEN** a text column containing a 500-character value
- **WHEN** `introspect(conn, { samples: 1 })` is called
- **THEN** its sample has length 100

#### Scenario: Explicit redaction

- **WHEN** `introspect(conn, { samples: 3, redactColumns: ["events.note", "*.email"] })` is called
- **THEN** `events.note` and `accounts.email` have `redacted: true` and no `samples`; `events.kind` still has samples

#### Scenario: Default redaction

- **GIVEN** a table with columns `password text`, `api_token text`, `Secret_Key text`, `card_no text`, `name text` holding values
- **WHEN** `introspect(conn, { samples: 3 })` is called
- **THEN** the first four have `redacted: true` and no samples and `name` has samples; with `redactDefaults: false` the first four have samples and no `redacted` key

#### Scenario: Other types

- **WHEN** `introspect(conn, { samples: 3 })` is called with `fx.kitchen_sink` holding a row
- **THEN** columns of type `other` have no `samples` key

#### Scenario: Invalid options

- **WHEN** `introspect` is called with `{ samples: 11 }`, `{ samples: -1 }`, `{ samples: 1.5 }`, `{ extra: true }`, `{ redactColumns: "events.note" }`
- **THEN** each call rejects with code `invalid_config`

### Requirement: Mapping to the group 2 SourceSchema

`toSourceSchema(sourceId: string, schema: Schema): SourceSchema` SHALL return `{ sources: { [sourceId]: { tables: [{ name, columns: [{ name, type }] }] } } }` with tables and columns in the same order, and no other keys (no `nativeType`, `nullable`, `samples`, `redacted`). It SHALL NOT modify its input. The result SHALL be accepted by `validateDashboard(dashboard, { schema })` of `@paneloom/catalog` without further conversion.

#### Scenario: Fixture mapping

- **WHEN** `toSourceSchema("crm", await introspect(conn))` is called on the fixture
- **THEN** the result equals `{ sources: { crm: { tables: [{ name: "accounts", columns: [{ name: "id", type: "number" }, { name: "email", type: "text" }] }, { name: "events", columns: [{ name: "id", type: "number" }, { name: "kind", type: "text" }, { name: "amount", type: "number" }, { name: "happened_at", type: "timestamp" }, { name: "ok", type: "boolean" }, { name: "note", type: "text" }] }] } } }`

#### Scenario: Used by the catalog validator

- **GIVEN** a dashboard with one `KpiCard` over source `crm`, table `events`, measure `{ "agg": "sum", "field": "amount", "alias": "total" }`, and another with `field` `"nope"`
- **WHEN** both are validated with `{ schema: toSourceSchema("crm", schema) }`
- **THEN** the first is `ok` and the second has an `unknown_column` issue

#### Scenario: Pure

- **WHEN** `toSourceSchema` is called on a deeply frozen `Schema` that has samples
- **THEN** it does not throw and the output has no `samples` anywhere

### Requirement: Introspection failures

If the connection is closed, `introspect` SHALL reject with `connection_closed`. Any other database failure SHALL reject with `execution_failed`. Timeouts of sampling SHALL reject with `timeout`.

#### Scenario: Closed

- **WHEN** `introspect` is called on a closed connection
- **THEN** it rejects with code `connection_closed`
