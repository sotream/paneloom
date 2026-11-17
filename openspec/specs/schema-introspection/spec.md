# schema-introspection Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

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

`options` SHALL accept `{ samples?: number, values?: boolean, redactColumns?: string[], redactDefaults?: boolean }` and nothing else; anything else (an unknown key, `samples` that is not an integer from 0 to 10, `values` that is not a boolean) SHALL reject with a `DataError` of code `invalid_config`. With `samples` absent or `0` and `values` absent or `false` no `samples` or `values` key appears anywhere in the result. With `samples: n`, each column of type `number`, `text`, `boolean`, `date` or `timestamp` gets `samples`: at most `n` distinct non-null values taken from the first 1000 non-null rows of the column (in no promised order), mapped like query results, with strings cut to 100 characters; a column with no non-null values gets no `samples` key. Columns of type `other` never get samples. With `values: true`, each `text` column that qualifies as a category (at most 20 distinct non-null values among the first 10 000 non-null rows, none longer than 64 characters, not redacted, name not on the personal-data list) gets `values`, all its distinct values, and no `samples`. A column is redacted, gets `redacted: true` and neither `samples` nor `values`, if its `"table.column"` or `"*.column"` appears in `redactColumns`, or, unless `redactDefaults` is `false`, if its name matches the case-insensitive pattern `pass(word)?|passwd|secret|token|api[_-]?key|ssn|card|cvv|iban|private[_-]?key`. Sampling and the category read SHALL use the same read-only transaction and a timeout of 10 seconds per column for samples and 5 seconds per column for values, and values SHALL only ever be read, never logged.

#### Scenario: Off by default

- **WHEN** `introspect(conn)` and `introspect(conn, { samples: 0 })` are called
- **THEN** no column in either result has a `samples` or a `values` key

#### Scenario: Samples

- **WHEN** `introspect(conn, { samples: 3 })` is called on the fixture
- **THEN** `events.kind` has `samples` of length 3 whose members are distinct and a subset of `["signup", "purchase", "refund"]`; `events.ok` has `samples` of length 2; `events.amount` has 3 distinct numbers; `events.note` has at most 3 strings and no `null`

#### Scenario: Category values

- **WHEN** `introspect(conn, { values: true })` is called on the fixture
- **THEN** `events.kind` has `values` equal to the three kinds and no `samples`; `events.amount` and `events.id` have neither; `accounts.email` has no `values`

#### Scenario: Unknown option

- **WHEN** `introspect(conn, { values: "yes" })` is called
- **THEN** it rejects with `invalid_config`

### Requirement: Mapping to the group 2 SourceSchema

`toSourceSchema(sourceId: string, schema: Schema): SourceSchema` SHALL return `{ sources: { [sourceId]: { tables: [{ name, columns: [{ name, type }] }] } } }` with tables and columns in the same order, WITHOUT any column whose `redacted` is `true` (a query on it is then an unknown column), and no other keys (no `nativeType`, `nullable`, `samples`, `redacted`). A table whose columns are all hidden stays, with an empty `columns`. It SHALL NOT modify its input. The result SHALL be accepted by `validateDashboard(dashboard, { schema })` of `@paneloom/catalog` without further conversion.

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

#### Scenario: A hidden column is left out

- **WHEN** `toSourceSchema("crm", schema)` is called on a schema where `events.note` has `redacted: true`
- **THEN** the columns of `events` are the others, in order, and `validateDashboard` of a widget with `field` `"note"` reports `unknown_column`

### Requirement: Introspection failures

If the connection is closed, `introspect` SHALL reject with `connection_closed`. Any other database failure SHALL reject with `execution_failed`. Timeouts of sampling SHALL reject with `timeout`.

#### Scenario: Closed

- **WHEN** `introspect` is called on a closed connection
- **THEN** it rejects with code `connection_closed`

### Requirement: Enum order and distinct counts

Introspection of a PostgreSQL source SHALL give a column whose type, or whose domain's base type, is an enum `enumValues`: its labels in `pg_enum.enumsortorder` order, at most 200 (more gives none). `LogicalType` SHALL stay `text`. A `ResultColumn` of a dimension on such a column SHALL carry `enumOrder` with the same labels. Neither SHALL be sent to the model. Introspection SHALL also give a column `distinct`, an estimate of its distinct non-null values from `pg_stats.n_distinct` (a negative value is a fraction of `pg_class.reltuples`), in one query for the schema, with no table scan; a column with no statistics, or one the role may not read, or a hidden one, SHALL have none.

#### Scenario: An enum

- **WHEN** a table has a column of an enum type declared as new, qualified, won, lost
- **THEN** its `enumValues` are new, qualified, won, lost and a run's dimension column carries `enumOrder` the same

#### Scenario: A text column

- **WHEN** a column is text
- **THEN** it has no `enumValues`

#### Scenario: A count from statistics

- **WHEN** a table has been analysed and a column has 200 distinct values
- **THEN** its `distinct` is about 200 and no query read the table's rows

#### Scenario: No statistics

- **WHEN** a table has never been analysed
- **THEN** its columns have no `distinct`

### Requirement: A hidden column is always flagged

`introspect` SHALL set `redacted: true` on every column that Settings hide (a bare name or `table.column` in `redactColumns`) or that the default redaction pattern matches (unless `redactDefaults` is `false`), for every combination of options: with `samples` and `values` absent or off as well as on, and for a column of type `other`. A flagged column SHALL have no `samples`, no `values` and no `enumValues`. The flag is what the validator view, the prompt and the compiler go by.

#### Scenario: Flag with no sampling

- **WHEN** `introspect(conn, { redactColumns: ["note"] })` is called with no `samples` and no `values`
- **THEN** `note` has `redacted: true` and a column named `password` has it too; no other column has it
