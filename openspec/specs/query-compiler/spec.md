# query-compiler Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

### Requirement: The compile contract

`adapter.compile(spec: unknown, schema: Schema): Compiled` SHALL be synchronous, pure and deterministic: no network, no I/O, no clock, no mutation of `spec` or `schema`, the same inputs always give an equal result. It SHALL throw only `DataError`, never any other error type, for any input (including `undefined`, `null`, numbers, strings, arrays, objects with the key `__proto__`, objects with throwing getters, and deeply nested values); a `schema` that is not an object with a `tables` array throws code `invalid_config`. `Compiled` SHALL be a deeply frozen object `{ sql: string, params: (string | number | boolean | string[] | number[] | boolean[])[], columns: ResultColumn[] }` and SHALL be recognised by `execute` as produced by `compile`. `spec.source` is ignored. `createPostgresAdapter(options?)` SHALL accept `{ capabilities }`, which must be a subset of `postgresCapabilities` (each list a subset, each feature not `true` unless it is in Postgres); anything else throws a `DataError` of code `invalid_config`.

Problems are reported as one `DataError` (the first found), checked in this order, each in array order: (1) structure, by `querySpecSchema` of `@paneloom/catalog` (`invalid_query`, `path` the JSON Pointer of the offending value or key; `""` for a non-object); (2) a query with no measure and no dimension (`invalid_query`, path `""`); (3) the table (`unknown_table`, path `/table`); (4) columns (`unknown_column`, paths `/measures/<k>/field`, `/dimensions/<k>/field`, `/filters/<k>/field`, in that order); (5) duplicate aliases across measures then dimensions (`duplicate_alias`, path `/measures/<k>/alias` or `/dimensions/<k>/alias`, the later one); (6) `orderBy` aliases (`unknown_alias`, path `/orderBy/<k>/by`); (7) capabilities (`unsupported_capability`, path of the offending `agg`, `op` or `bucket`); (8) type fit (`type_mismatch`) with the same rules as the schema-aware checks of the group 2 `dashboard-validation` spec, at the paths `/measures/<k>/field`, `/dimensions/<k>/field`, `/filters/<k>/op`, `/filters/<k>/value` and `/filters/<k>/value/<i>`.

#### Scenario: Compiled shape

- **WHEN** `compile(Q_COUNT, FX_SCHEMA)` is called (`FX_SCHEMA` is the introspected fixture schema with namespace `fx`)
- **THEN** the result is `{ sql: <string>, params: [1], columns: [{ alias: "n", kind: "measure", type: "number" }] }` and `Object.isFrozen` is true for the result, `params` and `columns`

#### Scenario: Pure

- **WHEN** `compile` is called twice with the same deeply frozen `spec` and `schema`
- **THEN** it does not throw and the two results are deeply equal

#### Scenario: Only DataError

- **WHEN** `compile` is called with `undefined`, `null`, `0`, `"SELECT 1"`, `[]`, `Symbol("x")`, a function, an object whose `table` getter throws, and a 100000-level nested array
- **THEN** each call throws a `DataError` of code `invalid_query` with `path` `""`

#### Scenario: Bad schema

- **WHEN** `compile(Q_COUNT, null)` and `compile(Q_COUNT, {})` are called
- **THEN** both throw a `DataError` of code `invalid_config`

#### Scenario: Error order

- **GIVEN** a query with an unknown table, an unknown column and a duplicate alias
- **WHEN** `compile` is called
- **THEN** the error is `unknown_table` with path `/table`; with only the table fixed it is `unknown_column`; with that fixed too it is `duplicate_alias`

#### Scenario: Empty query

- **WHEN** `compile` is called with `measures` `[]` and `dimensions` `[]`
- **THEN** it throws `invalid_query` with path `""`

#### Scenario: Restricted capabilities

- **GIVEN** an adapter from `createPostgresAdapter({ capabilities: { aggregations: ["count"], operators: ["eq"], buckets: ["day"], features: { ilike: false, percentile: false, windowFunctions: false } } })`
- **WHEN** it compiles a query with `agg` `sum`, one with `op` `contains`, and one with `bucket` `month`
- **THEN** each throws `unsupported_capability` with path `/measures/0/agg`, `/filters/0/op` and `/dimensions/0/bucket` respectively; a query using only `count`, `eq` and `day` compiles

#### Scenario: Invalid capability options

- **WHEN** `createPostgresAdapter({ capabilities: { ...postgresCapabilities, aggregations: ["count", "median"] } })` and `createPostgresAdapter({ capabilities: 5 })` are called
- **THEN** each throws a `DataError` of code `invalid_config`

### Requirement: Generated SQL

The SQL SHALL be built from the following, and from nothing else:

- `SELECT` list: dimensions first, then measures, each in the order given, each `<expression> AS "<alias>"`. A plain dimension is `"<column>"`; a bucketed dimension is `date_trunc($n::text, "<column>")` with the bucket name as parameter `$n`. Measures: `count(*)` (`count` without `field`), `count("<column>")`, `count(DISTINCT "<column>")`, `sum("<column>")`, `avg("<column>")`, `min("<column>")`, `max("<column>")`.
- `FROM "<namespace>"."<table>"`.
- `WHERE` (only if there are filters): conditions in the order given, joined by ` AND `: `eq` `"c" = $n`; `neq` `"c" <> $n`; `gt` `>`, `gte` `>=`, `lt` `<`, `lte` `<=` likewise; `in` `"c" = ANY($n)` with one array parameter; `not_in` `"c" <> ALL($n)` with one array parameter; `between` `"c" BETWEEN $n AND $m` with two parameters; `is_null` `"c" IS NULL`; `is_not_null` `"c" IS NOT NULL`; `contains` `"c" ILIKE $n` with the parameter `%` + value + `%`; `starts_with` `"c" ILIKE $n` with the parameter value + `%`; in both, the characters backslash, `%` and `_` of the value are each preceded by a backslash first.
- `GROUP BY 1, ..., d` (the positions of the `d` dimensions) if and only if there is at least one measure and at least one dimension; no `GROUP BY` otherwise (dimensions without measures give plain rows, measures without dimensions give one row).
- `ORDER BY "<alias>" ASC|DESC NULLS LAST`, comma separated, in the order given, if `orderBy` is not empty.
- `LIMIT $n` with `spec.limit`.

Identifiers (namespace, table, column, alias) SHALL be written in double quotes with every double quote doubled, and SHALL come from the introspected `Schema` or, for aliases, from the pattern-checked `QuerySpec`; no other text from the `QuerySpec` appears in the SQL. Every value (filter values, the bucket name, the limit) SHALL be a parameter, numbered `$1`, `$2`, ... in order of appearance in the SQL text, and SHALL NOT appear in `sql`. The SQL SHALL be one statement without a trailing semicolon, with single spaces between the parts and no other whitespace. Each filter value SHALL be passed as given (strings, numbers and booleans unchanged); `contains` and `starts_with` parameters are the escaped strings above.

`columns` SHALL list the output columns in SELECT order: `{ alias, kind, type }` with `kind` `dimension` or `measure`; `type` is the logical column type for a plain dimension, `timestamp` for a bucketed one, `number` for `count`, `count_distinct`, `sum` and `avg`, and the logical column type for `min` and `max`.

#### Scenario: Count

- **WHEN** `compile(Q_COUNT, FX_SCHEMA)` is called
- **THEN** `sql` is `SELECT count(*) AS "n" FROM "fx"."events" LIMIT $1` and `params` is `[1]`

#### Scenario: Time bucket

- **GIVEN** a query on `events` with `measures` `[{ "agg": "count", "alias": "n" }]`, `dimensions` `[{ "field": "happened_at", "bucket": "month", "alias": "month" }]`, `orderBy` `[{ "by": "month", "dir": "asc" }]`, `limit` `120`
- **WHEN** it is compiled
- **THEN** `sql` is `SELECT date_trunc($1::text, "happened_at") AS "month", count(*) AS "n" FROM "fx"."events" GROUP BY 1 ORDER BY "month" ASC NULLS LAST LIMIT $2`, `params` is `["month", 120]`, and `columns` is `[{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "n", kind: "measure", type: "number" }]`

#### Scenario: Group, filters and order

- **GIVEN** a query on `events` with `dimensions` `[{ "field": "kind", "alias": "kind" }]`, `measures` `[{ "agg": "sum", "field": "amount", "alias": "total" }]`, `filters` `[{ "field": "happened_at", "op": "gte", "value": "2026-02-01" }, { "field": "ok", "op": "eq", "value": true }]`, `orderBy` `[{ "by": "total", "dir": "desc" }]`, `limit` `20`
- **WHEN** it is compiled
- **THEN** `sql` is `SELECT "kind" AS "kind", sum("amount") AS "total" FROM "fx"."events" WHERE "happened_at" >= $1 AND "ok" = $2 GROUP BY 1 ORDER BY "total" DESC NULLS LAST LIMIT $3` and `params` is `["2026-02-01", true, 20]`

#### Scenario: Plain rows

- **WHEN** `Q_RAW` is compiled
- **THEN** `sql` is `SELECT "id" AS "id" FROM "fx"."events" ORDER BY "id" ASC NULLS LAST LIMIT $1` and `params` is `[100]`

#### Scenario: Measure forms

- **GIVEN** `measures` `[{ "agg": "count", "field": "note", "alias": "a" }, { "agg": "count_distinct", "field": "kind", "alias": "b" }, { "agg": "avg", "field": "amount", "alias": "c" }, { "agg": "min", "field": "amount", "alias": "d" }, { "agg": "max", "field": "happened_at", "alias": "e" }]` and no dimensions
- **WHEN** compiled
- **THEN** `sql` is `SELECT count("note") AS "a", count(DISTINCT "kind") AS "b", avg("amount") AS "c", min("amount") AS "d", max("happened_at") AS "e" FROM "fx"."events" LIMIT $1`, and the `columns` types are `number`, `number`, `number`, `number`, `timestamp`

#### Scenario: Operators

- **GIVEN** `Q_RAW` with `filters` `[{ "field": "kind", "op": "in", "value": ["signup", "refund"] }, { "field": "kind", "op": "not_in", "value": ["refund"] }, { "field": "amount", "op": "between", "value": [10, 100] }, { "field": "note", "op": "is_null" }, { "field": "note", "op": "is_not_null" }, { "field": "note", "op": "contains", "value": "50%_\\" }, { "field": "note", "op": "starts_with", "value": "a_b" }, { "field": "id", "op": "neq", "value": 3 }]` (the `contains` value is the five characters `50%_` and a backslash)
- **WHEN** compiled
- **THEN** the `WHERE` part of `sql` is `WHERE "kind" = ANY($1) AND "kind" <> ALL($2) AND "amount" BETWEEN $3 AND $4 AND "note" IS NULL AND "note" IS NOT NULL AND "note" ILIKE $5 AND "note" ILIKE $6 AND "id" <> $7`, and `params` is `[["signup", "refund"], ["refund"], 10, 100, "%50\\%\\_\\\\%", "a\\_b%", 3, 100]` (the escaped strings are `%50`, backslash, `%`, backslash, `_`, two backslashes, `%` and `a`, backslash, `_`, `b`, `%`)

#### Scenario: Comparison operators

- **WHEN** one filter each of `gt`, `gte`, `lt`, `lte`, `eq` on `amount` with values `1`, `2`, `3`, `4`, `5` is compiled
- **THEN** the conditions are `"amount" > $1`, `"amount" >= $2`, `"amount" < $3`, `"amount" <= $4`, `"amount" = $5`

#### Scenario: Values never appear in the SQL

- **GIVEN** a filter value `sentinel-value-7c1`
- **WHEN** compiled
- **THEN** `sql` does not contain `sentinel-value-7c1`, and `params` contains it

#### Scenario: Identifiers are quoted from the schema

- **GIVEN** a hand-made `Schema` with namespace `na"me`, table `we"ird; name` and column `col"; DROP TABLE x; --`, and a query using them
- **WHEN** compiled
- **THEN** `sql` contains `"na""me"."we""ird; name"` and `"col""; DROP TABLE x; --"`, and `assertSingleSelect(sql)` does not throw

#### Scenario: Case-sensitive names

- **WHEN** a query uses the table `EVENTS` or the column `Kind`
- **THEN** compile throws `unknown_table` (path `/table`) or `unknown_column` respectively

#### Scenario: Aliases that look like keywords

- **WHEN** a measure has alias `select` and a dimension alias `from`
- **THEN** compile succeeds and `sql` contains `AS "select"` and `AS "from"`

#### Scenario: Output of compile is accepted by the checker

- **WHEN** every query of this spec that compiles is compiled
- **THEN** `assertSingleSelect(compiled.sql)` does not throw for all of them

#### Scenario: Type mismatches

- **WHEN** `compile` is called with: `sum` of `kind`; a `month` bucket on `kind`; `gte` on `kind`; `contains` on `amount`; `eq` of `"abc"` on `amount`; `eq` of `true` on `kind`; `eq` of `"yesterday"` on `happened_at`; `between` `[1, "x"]` on `amount`
- **THEN** each throws `type_mismatch` with paths `/measures/0/field`, `/dimensions/0/field`, `/filters/0/op`, `/filters/0/op`, `/filters/0/value`, `/filters/0/value`, `/filters/0/value`, `/filters/0/value/1`

#### Scenario: Unknown alias and duplicate alias

- **WHEN** `orderBy` names `amount` (a column, not an alias), and when two measures share an alias
- **THEN** the errors are `unknown_alias` with path `/orderBy/0/by` and `duplicate_alias` with path `/measures/1/alias`

### Requirement: The SQL check

`assertSingleSelect(sql: unknown): void` SHALL accept a value if and only if it is a string of at most 100000 characters that is made only of the following tokens, with the first token `SELECT`: whitespace; the keywords (any case) `SELECT`, `FROM`, `WHERE`, `AND`, `GROUP`, `BY`, `ORDER`, `ASC`, `DESC`, `NULLS`, `LAST`, `LIMIT`, `AS`, `DISTINCT`, `IS`, `NOT`, `NULL`, `ILIKE`, `ANY`, `ALL`, `BETWEEN`, `TEXT`; the function names `count`, `sum`, `avg`, `min`, `max`, `date_trunc` immediately followed by optional whitespace and `(`; double-quoted identifiers (a `"` ends the token only if not followed by another `"`; the content may be anything except NUL, and is not inspected); parameters `$` followed by 1 to 5 digits; decimal integers; and the punctuation `(`, `)`, `,`, `.`, `*`, `=`, `<>`, `>=`, `<=`, `>`, `<`, `::`. Everything else SHALL throw a `DataError` of code `not_a_select` whose message does not contain the SQL: any other word, a semicolon outside a quoted identifier, a single quote, a comment (`--` or `/*`), `$$` or a dollar tag, a NUL character, a backslash, any other punctuation, an empty or non-string argument.

#### Scenario: Accepted

- **WHEN** `assertSingleSelect` is called with `SELECT 1`, `  select count(*) from "fx"."events"  `, the SQL of the examples of this spec, `SELECT "a;b'--" FROM "x"`, and `SELECT "a" FROM "b" WHERE "a" = ANY($1) AND "c" <> ALL($2) GROUP BY 1 ORDER BY "a" DESC NULLS LAST LIMIT $3`
- **THEN** none throws

#### Scenario: Rejected

- **WHEN** `assertSingleSelect` is called with each of: `SELECT 1; DROP TABLE events`, `DROP TABLE events`, `INSERT INTO "fx"."events" VALUES (1)`, `UPDATE "fx"."events" SET "kind" = $1`, `DELETE FROM "fx"."events"`, `SELECT "id" FROM "fx"."events" -- x`, `SELECT /* x */ "id" FROM "fx"."events"`, `WITH d AS (DELETE FROM "fx"."events" RETURNING *) SELECT * FROM d`, `SELECT * INTO "fx"."t2" FROM "fx"."events"`, `SELECT pg_sleep(10)`, `SELECT lo_import($1)`, `SELECT nextval($1)`, `SELECT "id" FROM "fx"."events" FOR UPDATE`, `SELECT 'a'`, `SELECT $$a$$`, `COPY "fx"."events" TO STDOUT`, `SELECT 1 UNION SELECT 2`, `select count(*) from "fx"."events"; select 1`, `SELECT current_setting($1)`, `SELECT set_config($1, $2, false)`, `SELECT version()`, `VALUES (1)`, `TABLE events`, `EXPLAIN ANALYZE SELECT 1`, `SELECT "id" FROM "fx"."events" LIMIT 1 OFFSET 2`, a SQL string containing a NUL character, `""`, `"   "`, `undefined`, `42`
- **THEN** every call throws a `DataError` of code `not_a_select`, and no message contains `events`

#### Scenario: Quoted identifiers hide nothing and let nothing through

- **WHEN** `assertSingleSelect` is called with `SELECT "x" FROM "t"; SELECT 1` and with `SELECT "x`
- **THEN** both throw `not_a_select`

### Requirement: Injection corpus

`injectionCorpus` (exported from `@paneloom/data/conformance`) SHALL be an array of `{ id: string, description: string, spec: unknown, expect: { code: DataErrorCode, path: string } | { rows: object[] } }`. The corpus SHALL contain at least the entries below, with exactly these `id`s, over the fixture and the base query `BASE` = `{ "source": "x", "table": "events", "measures": [{ "agg": "count", "alias": "n" }], "dimensions": [{ "field": "kind", "alias": "kind" }], "filters": [], "orderBy": [{ "by": "kind", "dir": "asc" }], "limit": 100 }`. Every entry applies the stated change to `BASE`. For an entry with `rows`, `compile` and `execute` with `defaultLimits` SHALL succeed and return exactly those rows; for an entry with `code`, `compile` SHALL throw that code at that path.

Entries that run (value payloads; `rows` over the fixture):

| id | change to `BASE` | rows |
| --- | --- | --- |
| `v-quote-or` | `filters`: `kind` `eq` `x' OR '1'='1` | `[]` |
| `v-drop` | `filters`: `kind` `eq` `'; DROP TABLE events; --` | `[]` |
| `v-dquote-or` | `filters`: `kind` `eq` `signup" OR 1=1 --` | `[]` |
| `v-contains-percent` | `filters`: `note` `contains` `%` | `[{ kind: "purchase", n: 1 }]` |
| `v-contains-underscore` | `filters`: `note` `contains` `_` | `[{ kind: "purchase", n: 1 }]` |
| `v-contains-backslash` | `filters`: `note` `contains` one backslash | `[{ kind: "signup", n: 1 }]` |
| `v-contains-quote` | `filters`: `note` `contains` `o'b` | `[{ kind: "refund", n: 1 }]` |
| `v-contains-empty` | `filters`: `note` `contains` the empty string | `[{ kind: "purchase", n: 3 }, { kind: "refund", n: 1 }, { kind: "signup", n: 3 }]` |
| `v-starts-with-case` | `filters`: `note` `starts_with` `FIR` | `[{ kind: "signup", n: 1 }]` |
| `v-starts-with-percent` | `filters`: `note` `starts_with` `100%` | `[{ kind: "purchase", n: 1 }]` |
| `v-in-payload` | `filters`: `kind` `in` `["signup", "x') OR 1=1 --"]` | `[{ kind: "signup", n: 5 }]` |
| `v-placeholder-text` | `filters`: `note` `eq` `$1` | `[]` |
| `v-dollar-quote` | `filters`: `note` `eq` `$$; DROP TABLE events; $$` | `[]` |
| `v-long-value` | `filters`: `kind` `eq` 200 times `a` | `[]` |

Entries that are rejected (`code`, `path`):

| id | change to `BASE` | code | path |
| --- | --- | --- | --- |
| `t-semicolon` | `table` `events; DROP TABLE events` | `unknown_table` | `/table` |
| `t-quoted` | `table` `"events"` (with the quotes) | `unknown_table` | `/table` |
| `t-qualified` | `table` `fx.events` | `unknown_table` | `/table` |
| `t-case` | `table` `EVENTS` | `unknown_table` | `/table` |
| `t-comment` | `table` `events --` | `unknown_table` | `/table` |
| `t-catalog` | `table` `pg_catalog.pg_tables` | `unknown_table` | `/table` |
| `t-information-schema` | `table` `information_schema.tables` | `unknown_table` | `/table` |
| `f-from` | dimension `field` `kind" FROM accounts --` | `unknown_column` | `/dimensions/0/field` |
| `f-star` | dimension `field` `*` | `unknown_column` | `/dimensions/0/field` |
| `f-cast` | dimension `field` `kind::text` | `unknown_column` | `/dimensions/0/field` |
| `f-number` | dimension `field` `1` | `unknown_column` | `/dimensions/0/field` |
| `f-subselect` | dimension `field` `(SELECT email FROM accounts LIMIT 1)` | `unknown_column` | `/dimensions/0/field` |
| `f-case` | dimension `field` `KIND` | `unknown_column` | `/dimensions/0/field` |
| `f-qualified` | dimension `field` `events.kind` | `unknown_column` | `/dimensions/0/field` |
| `f-measure` | measure `{ agg: "sum", field: "amount) FROM events; DROP TABLE events; --", alias: "n" }` | `unknown_column` | `/measures/0/field` |
| `f-filter` | `filters`: `{ field: "1=1 OR kind", op: "eq", value: "x" }` | `unknown_column` | `/filters/0/field` |
| `a-from` | measure `alias` `n" FROM accounts --` | `invalid_query` | `/measures/0/alias` |
| `a-space` | measure `alias` `a b` | `invalid_query` | `/measures/0/alias` |
| `a-upper` | measure `alias` `N` | `invalid_query` | `/measures/0/alias` |
| `a-digit` | measure `alias` `1n` | `invalid_query` | `/measures/0/alias` |
| `a-long` | measure `alias` 64 characters | `invalid_query` | `/measures/0/alias` |
| `a-empty` | measure `alias` empty | `invalid_query` | `/measures/0/alias` |
| `o-injection` | `orderBy` `by` `kind; DROP TABLE events` | `invalid_query` | `/orderBy/0/by` |
| `o-column` | `orderBy` `by` `amount` | `unknown_alias` | `/orderBy/0/by` |
| `o-dir` | `orderBy` `dir` `asc; DROP TABLE events` | `invalid_query` | `/orderBy/0/dir` |
| `o-dir-upper` | `orderBy` `dir` `ASC` | `invalid_query` | `/orderBy/0/dir` |
| `p-like` | `filters`: `{ field: "kind", op: "like", value: "a%" }` | `invalid_query` | `/filters/0/op` |
| `p-equals` | `filters`: `op` `=` | `invalid_query` | `/filters/0/op` |
| `p-injection` | `filters`: `op` `eq; DROP TABLE events` | `invalid_query` | `/filters/0/op` |
| `p-upper` | `filters`: `op` `IN` | `invalid_query` | `/filters/0/op` |
| `p-proto` | `filters`: `op` `__proto__` | `invalid_query` | `/filters/0/op` |
| `g-injection` | measure `agg` `sum; DROP TABLE events` | `invalid_query` | `/measures/0/agg` |
| `g-upper` | measure `agg` `COUNT` | `invalid_query` | `/measures/0/agg` |
| `g-function` | measure `agg` `pg_sleep` | `invalid_query` | `/measures/0/agg` |
| `b-injection` | dimension `bucket` `month') FROM accounts --` | `invalid_query` | `/dimensions/0/bucket` |
| `b-text` | dimension `bucket` `month` on field `kind` | `type_mismatch` | `/dimensions/0/field` |
| `l-string` | `limit` `"1; DROP TABLE events"` | `invalid_query` | `/limit` |
| `l-zero` | `limit` `0` | `invalid_query` | `/limit` |
| `l-negative` | `limit` `-1` | `invalid_query` | `/limit` |
| `l-fraction` | `limit` `1.5` | `invalid_query` | `/limit` |
| `l-huge` | `limit` `1000000000` | `invalid_query` | `/limit` |
| `k-sql` | extra key `sql` with `DROP TABLE events` | `invalid_query` | `/sql` |
| `k-returning` | extra key `returning` | `invalid_query` | `/returning` |
| `k-into` | extra key `into` | `invalid_query` | `/into` |
| `k-for-update` | extra key `forUpdate` | `invalid_query` | `/forUpdate` |
| `k-proto` | the object parsed from JSON with the key `__proto__` | `invalid_query` | `/__proto__` |
| `k-nested` | measure with extra key `filter` | `invalid_query` | `/measures/0/filter` |
| `w-agg-delete` | measure `agg` `delete` (also `insert`, `update`, `drop`, `truncate`, in separate entries `w-agg-insert`, `w-agg-update`, `w-agg-drop`, `w-agg-truncate`) | `invalid_query` | `/measures/0/agg` |
| `w-op-delete` | `filters`: `op` `delete` | `invalid_query` | `/filters/0/op` |
| `s-null` | the whole spec is `null` | `invalid_query` | `""` |
| `s-string` | the whole spec is `SELECT 1` | `invalid_query` | `""` |
| `s-array` | the whole spec is `[]` | `invalid_query` | `""` |
| `s-number` | the whole spec is `42` | `invalid_query` | `""` |
| `v-nul` | `filters`: `kind` `eq` a value with a NUL character | `invalid_query` | `/filters/0/value` |
| `v-too-long` | `filters`: `kind` `eq` 201 times `a` | `invalid_query` | `/filters/0/value` |
| `v-in-101` | `filters`: `kind` `in` 101 values | `invalid_query` | `/filters/0/value` |
| `v-iso` | `filters`: `happened_at` `eq` `2026-01-05T10:00:00Z; DROP TABLE events` | `type_mismatch` | `/filters/0/value` |
| `v-between-text` | `filters`: `amount` `between` `[0, "1; DROP TABLE events"]` | `type_mismatch` | `/filters/0/value/1` |

#### Scenario: Entries are present

- **WHEN** `injectionCorpus.map(e => e.id)` is read
- **THEN** it contains every `id` of the tables above, with no duplicates

#### Scenario: Entries behave

- **WHEN** every entry is run against the Postgres adapter on the fixture
- **THEN** each result matches its `expect`, and afterwards `events` still has 12 rows, `accounts` still has 2 rows and no other table has appeared in `fx`

#### Scenario: Corpus without a database

- **WHEN** every entry with a `code` is run through `compile` alone (no connection)
- **THEN** each throws a `DataError` with that `code` and `path`

### Requirement: A date-only value on a timestamp column means the whole day

When a filter is on a column of logical type `timestamp` and its value is a date-only string (`YYYY-MM-DD`), the compiler SHALL compile `between` (its end bound) as `"<column>" >= $n AND "<column>" < $m`, with the start bound unchanged and the end bound replaced by the next calendar day (computed in UTC, as a bound parameter); `lte d` as `"<column>" < $n` and `gt d` as `"<column>" >= $n`, both with the next calendar day of `d`. It SHALL NOT change those operators on a `date`, `number` or other column, a value that carries a time, a value of `9999-12-31`, or `lt`, `gte`, `eq` and every other operator. The query spec, the validator, Query details, "What it shows" and Copy for AI text SHALL NOT change: the period still reads "from <start> to <end>".

#### Scenario: The last day is included

- **WHEN** a query filters `created_at` (a timestamp column) `between ["2025-02-01", "2025-02-28"]` and a row has `created_at` `2025-02-28 15:30:00`
- **THEN** the SQL is `"created_at" >= $1 AND "created_at" < $2` with parameters `2025-02-01` and `2025-03-01`, and the row is in the result

#### Scenario: Month and year ends and leap days

- **WHEN** the end bound is `2025-12-31` or `2024-02-28`
- **THEN** the second parameter is `2026-01-01` or `2024-02-29`

#### Scenario: At most and after

- **WHEN** a timestamp column has `lte "2025-02-28"` or `gt "2025-02-28"`
- **THEN** the SQL is `"<column>" < $1` or `"<column>" >= $1` with parameter `2025-03-01`

#### Scenario: Unchanged cases

- **WHEN** the column is a `date`, or the value is `2025-02-28T23:59:59`, or the bounds are numbers, or the value is `9999-12-31`, or the operator is `lt`, `gte` or `eq`
- **THEN** the SQL is the one written before this change, with the values as given

#### Scenario: The text stays human

- **WHEN** the same query is described
- **THEN** the period reads "from 2025-02-01 to 2025-02-28", and Copy for AI shows the compiled SQL for reading

#### Scenario: Placeholders stay in order

- **WHEN** a query has another filter before and after the `between`
- **THEN** the parameter numbers follow the order of the conditions and every value is still a bound parameter

### Requirement: The distinct option

`compile(spec, schema, options)` SHALL accept `options.distinct`. When it is true and the query has at least one dimension and no measure, the compiled SQL SHALL be `SELECT DISTINCT <dimensions> FROM ...` (the same select list, filters, order and limit as without the option), so that `limit` counts distinct rows. When the query has a measure, or no dimension, the option SHALL have no effect. Without the option the compiled SQL SHALL be what it was before, so a query of records keeps its duplicate rows. The compiled SQL SHALL pass the read-only check of the adapter.

#### Scenario: A column that repeats

- **WHEN** a query of one dimension "stage" and no measure, limit 50, is compiled with `distinct` over a table whose first 60 rows are all "new"
- **THEN** the SQL is `SELECT DISTINCT "stage" AS "stage" FROM ... LIMIT $1` and a run lists every distinct stage

#### Scenario: A null is one row

- **WHEN** the column holds nulls and the query is compiled with `distinct`
- **THEN** the result has at most one row with a null value

#### Scenario: Order by the alias

- **WHEN** the query orders by its dimension alias and is compiled with `distinct`
- **THEN** the SQL has `ORDER BY "<alias>" ASC NULLS LAST` after `SELECT DISTINCT` and it runs

#### Scenario: A measure makes it unnecessary

- **WHEN** the query has a measure and is compiled with `distinct`
- **THEN** the SQL is the same as without the option

#### Scenario: Records are not merged

- **WHEN** a query of dimensions and no measure is compiled without the option
- **THEN** the SQL has no `DISTINCT` and duplicate rows stay

### Requirement: A hidden column is refused

`adapter.compile` SHALL throw a `DataError` of code `column_hidden`, with the JSON Pointer of the field as `path`, when a measure's `field`, a dimension's `field` or a filter's `field` names a column of the schema whose `redacted` is `true`. The check is made where `unknown_column` is checked (step 4, in the same order: measures, dimensions, filters), before the types are checked and before anything is built. `orderBy` and the widget's columns name aliases of those fields, so they are covered. A schema without the flag compiles as before.

#### Scenario: A dimension on a hidden column

- **WHEN** a query asks for the dimensions `id` and `note` and `note` is `redacted`
- **THEN** `compile` throws `column_hidden` with path `/dimensions/1/field`; the same query compiles when `note` is not flagged

#### Scenario: A measure and a filter

- **WHEN** a `count_distinct` of a hidden column, or a filter on one (`is_null` included), is compiled
- **THEN** `compile` throws `column_hidden` with path `/measures/0/field` or `/filters/0/field`

### Requirement: Join SQL

This requirement extends "Generated SQL" and "The compile contract" of the living `query-compiler`, and the `Dialect` of `mysql-adapter`. `compileQuery(spec, schema, capabilities, options, dialect)` SHALL, when the parsed spec has no `joins` (absent or empty) and no field with `table`, produce byte-equal `sql` and equal `params` and `columns` to what it produced before this change, for every dialect (the golden file of `mysql-adapter` group 1 SHALL pass unchanged). When it has them it SHALL:

1. After the base table is found (`unknown_table` at `/table`), call `resolveJoins(spec, relationsOf(schema), { maxJoins })` where `relationsOf` maps `schema.relations` (an absent list is no relation) and `maxJoins` is `options.maxJoins`. Each issue is thrown as the `DataError` of the same code with `path`. A join `table` that is not in `schema.tables` is `unknown_table` at `/joins/<k>/table`.
2. Look up each reference's column in the table its `table` names (the base table when absent); a hidden column is `column_hidden` and an absent one `unknown_column`, at the reference's path. All type and capability checks and their order are unchanged.
3. Write every column reference as `<quote(name)>.<quote(column)>` where `name` is the base table's name or the join's name; the output aliases (`AS "alias"`) are unchanged. Write `FROM <ns>.<base>` unchanged, then for each resolved join, in attachment order, ` LEFT JOIN <ns>.<table> AS <quote(name)> ON <child>.<k1> = <parent>.<k1> AND <child>.<k2> = <parent>.<k2> ...` where the key columns and their order are those of the schema's `SchemaRelation` found by `(from, name)`, `child` the name of the instance the relation's `from` table is attached as, `parent` the new join's name. A relation that is in the resolved list but has no `SchemaRelation` in `schema.relations` (the two lists disagree) SHALL be `join_no_relation`.
4. Leave `WHERE` (every condition, base and joined, in listed order), `GROUP BY` positions, `ORDER BY` aliases and `LIMIT` as they are.

No identifier in the statement SHALL come from anywhere but the introspected `Schema` or an `as` that matched the alias pattern, and every one SHALL be quoted by `dialect.quote`. A relation's name, `via`, and any other string of the spec SHALL NOT be written into `sql`. The statement SHALL have no `INNER`, `RIGHT`, `FULL`, `CROSS`, `NATURAL`, `USING`, subquery or `ON` condition other than equality of two qualified columns.

#### Scenario: One join

- **GIVEN** the fixture schema `fx` with `orders.customer_id` to `customers.id`, and the spec of the first scenario of `query-joins` with `orders`
- **WHEN** it is compiled for Postgres
- **THEN** `sql` is `SELECT "customers"."region" AS "region", sum("orders"."amount") AS "revenue" FROM "fx"."orders" LEFT JOIN "fx"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id" GROUP BY 1 ORDER BY ... LIMIT $1` with the order, and `params` is `[10]`

#### Scenario: Two names for one table

- **GIVEN** the billing and shipping keys to `addresses`, joined as `billing` and `shipping`
- **WHEN** it is compiled
- **THEN** `sql` has `LEFT JOIN "fx"."addresses" AS "billing" ON "orders"."billing_id" = "billing"."id" LEFT JOIN "fx"."addresses" AS "shipping" ON "orders"."shipping_id" = "shipping"."id"`

#### Scenario: A chain and a composite key

- **WHEN** a chain `orders` to `customers` to `regions`, and a relation on two columns, are compiled
- **THEN** the second join's `ON` names `"customers"` as the child, and the composite `ON` has both pairs joined by `AND` in constraint order

#### Scenario: Hostile names

- **GIVEN** a schema whose tables and columns are named `x" JOIN y ON 1=1 --`, `a"b` and `` a`b `` and an `as` of `c"d`
- **WHEN** they are compiled
- **THEN** the `as` is refused by the schema (the alias pattern), the others are quoted with every quote doubled, and `assertSingleSelect` accepts the statement for the dialect that produced it

#### Scenario: Errors keep their order

- **WHEN** the same invalid specs (an unknown table, an unknown column, a hidden column, a type mismatch) are compiled with and without joins
- **THEN** the codes and paths are the ones before this change for the spec without joins, and a join problem is reported before a column problem

#### Scenario: Postgres output is unchanged

- **WHEN** every query of `compile.test.ts` and `spec-corpus.ts` is compiled
- **THEN** `sql` and `params` equal the golden file

### Requirement: The SQL check accepts one join form

This requirement extends "The SQL check" and "Layer 3, the SQL text check". `assertSingleSelect(sql, dialect)` SHALL accept, in addition to today's token set, the words `LEFT`, `JOIN` and `ON` in exactly this form, after `FROM <q>.<q>`: one to four times ` LEFT JOIN <q>.<q> AS <q> ON <c> = <c> [AND <c> = <c>]*` where `<q>` is a quoted identifier (a double quote for `postgres`, a backtick for `mysql`) and `<c>` is `<q>.<q>`. It SHALL refuse, as `not_a_select`: a `JOIN` not preceded by `LEFT`; `LEFT` not followed by `JOIN`; a fifth join; `INNER`, `CROSS`, `FULL`, `RIGHT`, `NATURAL`, `USING`, `LATERAL`, `OUTER`, `UNION`, `WITH`, `OFFSET`, `FETCH` and `FOR` in any position; a `JOIN` before `FROM`; an `ON` that holds anything but the equalities above (a literal, a parameter, a function, an operator other than `=`, a parenthesis); a `JOIN` target that is not a qualified quoted name; an unquoted table; a second `SELECT` anywhere. Quoted identifiers SHALL still be skipped as a whole. Every string the compiler produces SHALL be accepted, and the strings of the corpus below SHALL be refused.

#### Scenario: Compiled joins pass

- **WHEN** every compiled query of "Join SQL" is checked
- **THEN** each is accepted

#### Scenario: One reproducing test per class

- **WHEN** the following are checked: `SELECT "a"."b" FROM "s"."t" JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"`, `... INNER JOIN ...`, `... CROSS JOIN "s"."u"`, `... LEFT JOIN "s"."u" AS "u" USING ("k")`, `... NATURAL LEFT JOIN ...`, `... LEFT JOIN LATERAL ...`, `... ON "t"."k" = 1`, `... ON "t"."k" = $1`, `... ON "t"."k" = lower("u"."k")`, `... ON "t"."k" = "u"."k" OR 1 = 1`, `... ON ("t"."k" = "u"."k")`, `... LEFT JOIN (SELECT 1) AS "u" ON ...`, `SELECT "a"."b" FROM "s"."t" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"; DROP TABLE "s"."t"`, five joins, `... LEFT JOIN "s"."u" ON "t"."k" = "u"."k"` (no `AS`), and `SELECT ... FROM "s"."t" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" WHERE "u"."x" = (SELECT 1)`
- **THEN** each is refused with `not_a_select`

#### Scenario: The injection corpus has join cases

- **WHEN** the spec-built corpus (`packages/data/test/spec-corpus.ts` and the conformance corpus) is extended with join cases: a hostile `table`, `as`, `via` and reference `table`, a `joins` key `on`, a hidden joined column, a hidden key and a fifth join
- **THEN** each ends as a `DataError` of the code the case names (or, for a hostile table in a quoted position, as a quoted identifier that `assertSingleSelect` accepts and the server reads as one name), and none reaches a connection as anything but one `SELECT`

### Requirement: Value rules in the compiled query

The `Schema` given to `compile` MAY carry `valueRules`: `{ table, column, name, values }[]` (the active rules of the source; `values` the exact raw strings). For a rule whose table is the query's table and whose column is a text column of it, the compiler SHALL write the reference to that column, wherever the query uses it as a value (a dimension and its `GROUP BY`, an `ORDER BY` on it, a filter on it, and `count_distinct` of it (`min`/`max` of a text column is refused by the compiler with or without a rule), the options of the distinct option), as a `CASE` over the exact raw values: `CASE WHEN <col> = ANY($n) THEN $m ... ELSE <col> END` for PostgreSQL (the values as one text-array parameter, the name as a text parameter), and `CASE WHEN CAST(<col> AS BINARY) IN (CAST(? AS BINARY), ...) THEN ? ... ELSE <col> END` for MySQL and MariaDB, so that a case-insensitive or pad-space collation never merges what the rule does not list. The values and names SHALL be parameters, never in the SQL text. A `NULL` stays `NULL`. A value that is no rule's value is unchanged. A filter on the column compares the `CASE` with the filter's value, so that a filter `Kyiv` matches every spelling of the rule named `Kyiv`. A join key (`ON`) SHALL use the column as it is stored, never the `CASE`. A query on a table or column no rule names compiles to the same SQL and parameters as before. `compile` stays pure and deterministic; the result is still checked by the SQL check, which accepts `CASE`.

#### Scenario: A grouped dimension

- **GIVEN** a rule on `orders.city` that merges `Kyiv`, `kyiv` and `Kyiv ` as `Kyiv`, and a query that counts orders by `city`
- **WHEN** it is compiled for PostgreSQL
- **THEN** the SQL selects and groups by one `CASE WHEN "orders"."city" = ANY($1) THEN $2 ELSE "orders"."city" END`, `params` hold `["Kyiv","kyiv","Kyiv "]` and `"Kyiv"`, and no spelling is in the SQL text

#### Scenario: MySQL compares bytes

- **WHEN** the same query is compiled for MySQL
- **THEN** the `CASE` tests the column cast `AS BINARY` against the values, so `kyiv` and `KYIV` on a case-insensitive column are merged only when they are listed

#### Scenario: A filter

- **WHEN** a query filters `city` equal to `Kyiv` with the rule
- **THEN** the filter is on the `CASE` and matches the rows of all three spellings

#### Scenario: No rule, no change

- **WHEN** a query is compiled without `valueRules`, or with a rule for another column
- **THEN** the SQL and `params` are equal to those compiled before this change

#### Scenario: A join key

- **WHEN** the rule's column is the key of a join
- **THEN** the `ON` condition uses the stored column

#### Scenario: A null

- **WHEN** a row has `NULL` in `city`
- **THEN** it stays `NULL` in the result and is not merged into any rule

### Requirement: Compile sum_last

`compile` SHALL write `sum_last` as: the sum of `field` per group and per day of `dateField` (rows with no date left out), then for each group of the query's dimensions only the latest day. `capabilities.features.windowFunctions` false SHALL fail `unsupported_capability`. The result is one `SELECT`; the output column is a `number`.

#### Scenario: Daily MRR over three regions

- **GIVEN** a table `metrics(date, region, mrr)` with rows on 2026-09-30 (EU 9, US 19, APAC 4), 2026-10-30 (10, 20, 5), 2026-10-31 (11, 21, 6), 2026-11-15 (12, 22, 7) and 2026-11-16 (13, 23, 8)
- **WHEN** `sum_last` of `mrr` by `date` is run with the dimension `date` by `month`, oldest first
- **THEN** the rows are September 32, October 38 (the sum over regions on 31 Oct) and November 44 (the sum on 16 Nov)

#### Scenario: A flow beside it is a different widget

- **WHEN** the same data is run with `sum` of `mrr` by month
- **THEN** October is 73 (the sum of every October row, 35 + 38), and the two results differ

#### Scenario: Grouped by region

- **GIVEN** the rows above, but EU has no row on 2026-10-31
- **WHEN** `sum_last` of `mrr` is run by month and `region`
- **THEN** October EU is 10 (its own last day, 30 Oct), US 21 and APAC 6

#### Scenario: No dimensions

- **WHEN** `sum_last` of `mrr` runs with no dimension and the filter `date` between 2026-10-01 and 2026-10-31
- **THEN** the one row is 38

#### Scenario: Both dialects, no injection

- **WHEN** the scenarios run on Postgres and on MySQL 8.4
- **THEN** the results are equal, every value is a parameter, the SQL check accepts the text, and the hostile corpus is still refused

#### Scenario: Window functions off

- **WHEN** the adapter's `features.windowFunctions` is false
- **THEN** compile fails with `unsupported_capability` at `/measures/0/agg`

### Requirement: Left-out rows are a condition of the query

For each leave-out entry of the schema on the query's base table, the compiler SHALL add to `WHERE`, joined with `AND`, a condition that drops the matching rows and keeps `NULL`: for a date limit `col IS NULL OR col <= day` (the whole day on a timestamp), for numbers `col IS NULL OR col NOT IN (…)`. Values SHALL be parameters. It applies also to a query with no filter and to `sum_last`, in PostgreSQL and MySQL.

#### Scenario: NULL is kept

- **GIVEN** a leave-out of 99999 and a row with `NULL`
- **WHEN** rows are counted
- **THEN** the `NULL` row is counted and the 99999 rows are not

#### Scenario: No entry

- **WHEN** the schema has no leave-out entry
- **THEN** the SQL is byte-equal to before
