# query-dialects Specification

## Purpose
TBD - created by archiving change mysql-adapter. Update Purpose after archive.

## Requirements

### Requirement: The compiler takes a dialect and Postgres does not change

`compileQuery` SHALL take a `Dialect` (default: the Postgres dialect) that supplies only the text of SQL: `quote(identifier)`, `bucket(bucket, column, param)`, `inList(column, values, not, param)`, `textMatch(column, pattern, param)`, `orderItem(column, alias, dir)`, `limit(n, param)`, `groupDistinct`, `dateValue(iso)`, `literal(value)` and `placeholder(index)`. Parsing, the order of errors, the checks of tables, columns, aliases, capabilities and types, the whole-day rewrite of a date-only value on a timestamp column, the `distinct` and `extraRow` options, the `columns` and `enumOrder` of the result and the freezing of `Compiled` SHALL be one body of code for every dialect. `createPostgresAdapter().compile` SHALL pass the Postgres dialect and SHALL produce byte-equal `sql` and equal `params` to what it produced before this change for every input.

`assertSingleSelect(sql, dialect?)` SHALL take `"postgres"` (the default, behaviour unchanged) or `"mysql"`. `displaySql(sql)` SHALL keep its one argument and SHALL read a backtick as the start of a quoted identifier, as it reads a double quote, remembering which character opened it. The backend SHALL build `sqlForReading` with the placeholder style and the literal syntax of the source's dialect.

#### Scenario: Postgres output is byte-equal

- **GIVEN** every query that `packages/data/test/compile.test.ts` and `packages/data/test/spec-corpus.ts` compile, with their schemas and options (`distinct`, `extraRow`)
- **WHEN** they are compiled before and after the change (the "before" strings are committed as a golden file)
- **THEN** `sql` and `params` are equal for all of them

#### Scenario: The whole suite still passes on Postgres

- **WHEN** `runConformance` is run against the Postgres adapter after the refactor
- **THEN** the report is `ok: true` with no check skipped that was not skipped before

#### Scenario: Same errors

- **WHEN** the same invalid specs are compiled with the Postgres and the MySQL dialect
- **THEN** the `DataError` code and `path` are equal for every spec: the dialect changes no error

#### Scenario: The display scanner reads both quotes

- **WHEN** `displaySql` is called with a Postgres statement whose identifier contains a backtick (`"a`b"`) and a MySQL statement whose identifier contains a double quote (`` `a"b` ``)
- **THEN** the clauses are split at the top level only, and the identifier is not cut

### Requirement: MySQL SQL generation

The MySQL dialect SHALL write SQL from the following and nothing else. Identifiers (database, table, column, alias) SHALL be in backticks with every backtick doubled and SHALL come from the introspected `Schema` or, for aliases, from the pattern-checked `QuerySpec`. Every value except the integer of `LIMIT` SHALL be a `?` with the value in `params`, in order of appearance, and SHALL NOT appear in `sql`. The SQL SHALL be one statement with no trailing semicolon, no comment, no quote and no hint, and `assertSingleSelect(sql, "mysql")` SHALL accept it.

- `SELECT` list: dimensions then measures, each `<expression> AS `alias``. Measures are `count(*)`, `count(c)`, `count(DISTINCT c)`, `sum(c)`, `avg(c)`, `min(c)`, `max(c)`. A bucketed dimension is: `hour` `DATE_ADD(CAST(DATE(c) AS DATETIME), INTERVAL HOUR(c) HOUR)`; `day` `CAST(DATE(c) AS DATETIME)`; `week` `CAST(DATE_SUB(DATE(c), INTERVAL WEEKDAY(c) DAY) AS DATETIME)` (the week starts on Monday); `month` `CAST(DATE_SUB(DATE(c), INTERVAL DAYOFMONTH(c) - 1 DAY) AS DATETIME)`; `quarter` `CAST(DATE_ADD(MAKEDATE(YEAR(c), 1), INTERVAL (QUARTER(c) - 1) * 3 MONTH) AS DATETIME)`; `year` `CAST(MAKEDATE(YEAR(c), 1) AS DATETIME)`. The bucket name is not a parameter; it is chosen from the closed list.
- `FROM `db`.`table``.
- `WHERE` (only with filters), conditions in order joined by ` AND `: `eq` `c = ?`, `neq` `c <> ?`, `gt`, `gte`, `lt`, `lte` likewise; `in` `c IN (?, ?, ...)` with one placeholder per value; `not_in` `c NOT IN (?, ...)`; `between` `c BETWEEN ? AND ?`; `is_null` `c IS NULL`; `is_not_null` `c IS NOT NULL`; `contains` ``LOWER(c) LIKE LOWER(?)`` with the parameter `%` + value + `%`; `starts_with` the same with the parameter value + `%`; in both the characters `\`, `%` and `_` of the value are each preceded by a backslash.
- `GROUP BY 1, ..., d` if and only if there is at least one measure and at least one dimension. With the `distinct` option, dimensions and no measure, `GROUP BY 1, ..., d` and no `DISTINCT`.
- `ORDER BY`, comma separated, in the order given: for `asc` ``ISNULL(`alias`), `alias` ASC``; for `desc` ``` `alias` DESC ```.
- `LIMIT n` where `n` is the validated integer (`spec.limit`, or `spec.limit + 1` with `extraRow`) written in decimal.

`Compiled.columns` SHALL be as for Postgres (`timestamp` for a bucket, `enumOrder` for an enum dimension).

#### Scenario: Count

- **WHEN** `Q_COUNT` is compiled for `FX_SCHEMA` (namespace `fx`)
- **THEN** `sql` is ``SELECT count(*) AS `n` FROM `fx`.`events` LIMIT 1`` and `params` is `[]`

#### Scenario: Time bucket

- **GIVEN** a query with `measures` `[{ "agg": "count", "alias": "n" }]`, `dimensions` `[{ "field": "happened_at", "bucket": "month", "alias": "month" }]`, `orderBy` `[{ "by": "month", "dir": "asc" }]`, `limit` `120`
- **WHEN** it is compiled
- **THEN** `sql` is ``SELECT CAST(DATE_SUB(DATE(`happened_at`), INTERVAL DAYOFMONTH(`happened_at`) - 1 DAY) AS DATETIME) AS `month`, count(*) AS `n` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`month`), `month` ASC LIMIT 120``, `params` is `[]`, and `columns` is `[{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "n", kind: "measure", type: "number" }]`

#### Scenario: Group, filters and order

- **GIVEN** a query with `dimensions` `[{ "field": "kind", "alias": "kind" }]`, `measures` `[{ "agg": "sum", "field": "amount", "alias": "total" }]`, `filters` `[{ "field": "happened_at", "op": "gte", "value": "2026-02-01" }, { "field": "ok", "op": "eq", "value": true }]`, `orderBy` `[{ "by": "total", "dir": "desc" }]`, `limit` `20`
- **WHEN** it is compiled
- **THEN** `sql` is ``SELECT `kind` AS `kind`, sum(`amount`) AS `total` FROM `fx`.`events` WHERE `happened_at` >= ? AND `ok` = ? GROUP BY 1 ORDER BY `total` DESC LIMIT 20`` and `params` is `["2026-02-01", true]`

#### Scenario: Plain rows

- **WHEN** `Q_RAW` is compiled
- **THEN** `sql` is ``SELECT `id` AS `id` FROM `fx`.`events` ORDER BY ISNULL(`id`), `id` ASC LIMIT 100`` and `params` is `[]`

#### Scenario: Measure forms

- **GIVEN** `measures` `[{ "agg": "count", "field": "note", "alias": "a" }, { "agg": "count_distinct", "field": "kind", "alias": "b" }, { "agg": "avg", "field": "amount", "alias": "c" }, { "agg": "min", "field": "amount", "alias": "d" }, { "agg": "max", "field": "happened_at", "alias": "e" }]`, no dimensions, `limit` `1`
- **WHEN** compiled
- **THEN** `sql` is ``SELECT count(`note`) AS `a`, count(DISTINCT `kind`) AS `b`, avg(`amount`) AS `c`, min(`amount`) AS `d`, max(`happened_at`) AS `e` FROM `fx`.`events` LIMIT 1``

#### Scenario: Operators

- **GIVEN** `Q_RAW` with `filters` `[{ "field": "kind", "op": "in", "value": ["signup", "refund"] }, { "field": "kind", "op": "not_in", "value": ["refund"] }, { "field": "amount", "op": "between", "value": [10, 100] }, { "field": "note", "op": "is_null" }, { "field": "note", "op": "is_not_null" }, { "field": "note", "op": "contains", "value": "50%_\\" }, { "field": "note", "op": "starts_with", "value": "a_b" }, { "field": "id", "op": "neq", "value": 3 }]` (the `contains` value is the five characters `50%_\`)
- **WHEN** compiled
- **THEN** the `WHERE` part of `sql` is ``WHERE `kind` IN (?, ?) AND `kind` NOT IN (?) AND `amount` BETWEEN ? AND ? AND `note` IS NULL AND `note` IS NOT NULL AND LOWER(`note`) LIKE LOWER(?) AND LOWER(`note`) LIKE LOWER(?) AND `id` <> ?``, and `params` is `["signup", "refund", "refund", 10, 100, "%50\\%\\_\\\\%", "a\\_b%", 3]`

#### Scenario: Descending puts null last without a flag

- **WHEN** a query orders by `n` descending
- **THEN** the `ORDER BY` is ``ORDER BY `n` DESC`` and a run on each CI server returns the `NULL` row last

#### Scenario: Ascending puts null last

- **WHEN** a query on `events.note` orders by `note` ascending
- **THEN** a run on each CI server returns the five `NULL` rows after every non-null row

#### Scenario: The distinct option

- **WHEN** a query with the dimension `kind`, `orderBy` `kind` ascending and `limit` `10` is compiled with `distinct: true`
- **THEN** `sql` is ``SELECT `kind` AS `kind` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`kind`), `kind` ASC LIMIT 10``, with `limit` `2` and `extraRow: true` it ends `LIMIT 3`, and with a measure the SQL equals the SQL without the option

#### Scenario: A whole day on a timestamp column

- **WHEN** a `between` of `["2026-02-01", "2026-02-28"]` on `happened_at` is compiled
- **THEN** the condition is ``` `happened_at` >= ? AND `happened_at` < ? ``` with `params` `["2026-02-01", "2026-03-01"]`

#### Scenario: Values never appear in the SQL

- **GIVEN** a filter value `sentinel-value-7c1`
- **WHEN** compiled
- **THEN** `sql` does not contain it and `params` does; the limit is the one value that is in the text

#### Scenario: Identifiers are quoted from the schema

- **GIVEN** a hand-made `Schema` with namespace ``na`me``, table ``we`ird; name`` and column ``col`; DROP TABLE x; --``
- **WHEN** a query using them is compiled
- **THEN** `sql` contains ``` `na``me`.`we``ird; name` ``` and ``` `col``; DROP TABLE x; --` ```, and `assertSingleSelect(sql, "mysql")` does not throw

#### Scenario: Aliases that look like keywords or like a column

- **WHEN** a measure has alias `select`, a dimension has alias `from`, and a measure has the alias `amount` (a column of the table with another meaning) and is ordered ascending
- **THEN** compile succeeds, `sql` contains ``AS `select` ``, ``AS `from` `` and ``ISNULL(`amount`)``, and a run on each CI server orders by the measure, not by the column

#### Scenario: Output of compile is accepted by the checker

- **WHEN** every query of this spec that compiles is compiled
- **THEN** `assertSingleSelect(compiled.sql, "mysql")` does not throw for all of them

### Requirement: MySQL buckets, week start and null order are the same as Postgres' in the results

For the fixture, the six buckets SHALL give these rows on every server (the week starts on Monday; the instants are UTC; a Sunday belongs to the week that began the Monday before):

- `hour`: one row per event, with the instant cut to the hour (`2026-01-05T10:00:00.000Z`, `2026-01-20T12:00:00.000Z`, `2026-01-21T09:00:00.000Z`, `2026-02-02T16:00:00.000Z`, `2026-02-14T08:00:00.000Z`, `2026-02-15T11:00:00.000Z`, `2026-02-28T23:00:00.000Z`, `2026-03-01T00:00:00.000Z`, `2026-03-10T10:00:00.000Z`, `2026-03-11T13:00:00.000Z`, `2026-03-31T22:00:00.000Z`, `2026-04-01T00:00:00.000Z`), each with `n` 1;
- `day`: one row per event with `T00:00:00.000Z`;
- `week`: `2026-01-05` 1, `2026-01-19` 2, `2026-02-02` 1, `2026-02-09` 2 (the Saturday 14 and the Sunday 15), `2026-02-23` 2 (the Saturday 28 and the Sunday 1 March), `2026-03-09` 2, `2026-03-30` 2, each at `T00:00:00.000Z`;
- `month`: `2026-01-01` 3, `2026-02-01` 4, `2026-03-01` 4, `2026-04-01` 1;
- `quarter`: `2026-01-01` 11, `2026-04-01` 1;
- `year`: `2026-01-01` 12.

`NULL` SHALL sort last in both directions on every server for a dimension and for a measure that can be `NULL`.

#### Scenario: All six buckets

- **WHEN** the conformance check `execute.buckets` runs on the Postgres adapter and on the MySQL adapter on each CI server
- **THEN** both give the rows above

#### Scenario: Null order

- **WHEN** the conformance check `execute.null-order` runs on both adapters
- **THEN** both put the `NULL` rows of `events.note` last, ascending and descending

#### Scenario: A TIMESTAMP column and a DATETIME column

- **GIVEN** a MySQL-only table with the same instants in a `DATETIME` column and in a `TIMESTAMP` column, on a server whose global `time_zone` is `+05:00`
- **WHEN** both columns are bucketed by `day` and `hour`
- **THEN** the rows are identical, in UTC

### Requirement: Values are normalised for the server

A filter value that is an ISO date or timestamp SHALL be written by the MySQL dialect in a form both servers read: a date-only value stays `YYYY-MM-DD`; a value with a time and no offset is read as UTC; a value with `Z` or an offset is converted to UTC; the result is `YYYY-MM-DD HH:MM:SS` with `.fff` (up to nine digits kept) only when the value had a fraction. A boolean value SHALL be bound as `1` or `0` by the executor while `Compiled.params` keeps the boolean. A number SHALL be bound as a JavaScript number.

#### Scenario: Timestamps

- **WHEN** the values `2026-02-01T10:30:00Z`, `2026-02-01T10:30:00+02:00`, `2026-02-01T10:30:00.250Z`, `2026-02-01T10:30` and `2026-02-01` are compiled as `gte` values on `happened_at`
- **THEN** the parameters are `2026-02-01 10:30:00`, `2026-02-01 08:30:00`, `2026-02-01 10:30:00.250`, `2026-02-01 10:30:00` and `2026-02-01`

#### Scenario: Boolean filter

- **WHEN** `ok eq false` is run on each CI server
- **THEN** the rows are `4`, `6`, `9`

### Requirement: Text comparison follows the collation, and the docs say so

`eq`, `neq`, `in`, `not_in`, `count_distinct` and the grouping of a text column SHALL use the column's own collation and SHALL NOT be forced to a binary collation. `contains` and `starts_with` SHALL be case-insensitive on every collation (`LOWER` on both sides). `docs/data-sources.md` SHALL state that under a case-insensitive collation `eq` and the distinct counts treat `Paid` and `paid` as one value, and that accent handling follows the collation, where Postgres compares exactly.

#### Scenario: Case

- **GIVEN** a table with the values `Paid`, `paid`, `PAID` in a `utf8mb4_0900_ai_ci` (MySQL) or `utf8mb4_general_ci` (MariaDB) column, and in a `utf8mb4_bin` column
- **WHEN** `eq` `paid`, `contains` `PAI` and `count_distinct` are run on both columns
- **THEN** the case-insensitive column gives `eq` 3 rows and `count_distinct` 1, the binary column gives 1 row and 3, and `contains` `PAI` gives 3 rows on both

#### Scenario: The corpus holds

- **WHEN** the `v-contains-*`, `v-starts-with-*`, `v-in-payload`, `v-placeholder-text` and `v-dollar-quote` entries of the injection corpus run on each CI server
- **THEN** each returns the rows it states (a value of `$1` or of `?` is inert text)

### Requirement: Reading SQL

`displaySql` SHALL lay a MySQL statement out one clause per line as it does for Postgres: ``SELECT `kind` AS `kind`, sum(`amount`) AS `total` FROM `fx`.`events` WHERE `happened_at` >= ? AND `ok` = ? GROUP BY 1 ORDER BY `total` DESC LIMIT 20`` reads as `SELECT`, the items indented on their own lines, `FROM`, `WHERE` and each `AND` on its own line, `GROUP BY`, `ORDER BY`, `LIMIT`. An `ORDER BY` key written as ``ISNULL(`a`), `a` ASC`` SHALL stay on one line as one key. Only whitespace SHALL differ from the input. `sqlForReading` SHALL replace each `?` outside backticks, in order, with the literal of its parameter: a string in single quotes with `'` doubled and `\` doubled, a number as written, a boolean as `TRUE` or `FALSE`, `NULL` as `NULL`. The note "The SQL below is for reading, not for running as is." stays.

#### Scenario: Display

- **WHEN** the statement of "Group, filters and order" is passed to `displaySql`
- **THEN** the result is the text with the lines `SELECT`, ``  `kind` AS `kind`,``, ``  sum(`amount`) AS `total` ``, ``FROM `fx`.`events` ``, ``WHERE `happened_at` >= ? ``, ``  AND `ok` = ? ``, `GROUP BY 1`, ``ORDER BY `total` DESC `` and `LIMIT 20`

#### Scenario: A two-key order

- **WHEN** a statement ends ``ORDER BY ISNULL(`a`), `a` ASC, `b` DESC LIMIT 5``
- **THEN** the display has `ORDER BY` on its own line, then ``  ISNULL(`a`), `a` ASC,`` and ``  `b` DESC``

#### Scenario: Filled in for reading

- **WHEN** `sqlForReading` is called with the `in` example and the parameters `["signup", "re'fund"]` and for `["a\\b"]` in a `LIKE`
- **THEN** the text has `IN ('signup', 're''fund')` and `'a\\b'`, and the run result of the Query tab (`sql`, `displaySql`, `params`) for a MySQL source holds the `?` form

#### Scenario: The audit log

- **WHEN** `GET /api/v1/runs` lists a run of a MySQL source and a run of a source that was deleted afterwards
- **THEN** `displaySql` is the readable form of each stored `sql`

### Requirement: The estimate of a MySQL or MariaDB query maps EXPLAIN FORMAT=JSON

The interface of `estimate` (`Estimate`, `options`, `estimate_unavailable`, the `guard` in `Limits`) belongs to `query-cost-guard` and SHALL NOT be redefined here, except for one widening that this requirement specifies: for an adapter that cannot give a cost, `Estimate.totalCost` MAY be absent. The guard SHALL then compare only the numbers that are present (`heldRows` with the held-rows limit always, `totalCost` with the cost limit only when present), the conformance estimate check SHALL accept an absent `totalCost` and still require every present number to be finite and not negative, and `docs/data-sources.md` SHALL say that the cost limit does not apply to such a source.

Until the MySQL adapter has `estimate`, it SHALL accept `limits.guard` and `limits.onGuard` and ignore them, and a MySQL or MariaDB source is not guarded; no code path of the group 2 pull request calls `estimate`. When it is implemented (task group 5, after the guard), `estimate` SHALL run `EXPLAIN FORMAT=JSON` as a constant prefix on SQL that `assertSingleSelect(sql, "mysql")` already accepted, with the bound parameters, in the transaction of the run, and SHALL NOT send `EXPLAIN ANALYZE` (MySQL) or `ANALYZE` (MariaDB), which run the statement. On MySQL it SHALL map `totalCost` to `query_block.cost_info.query_cost`, `planRows` to `rows_produced_per_join` of the last table of the join order, `heldRows` to the largest `rows_produced_per_join` of a table inside an `ordering_operation` or `grouping_operation` that has `using_filesort` or `using_temporary_table` true (`0` when none), and `nodes` to the `table` and operation blocks in plan order (`access_type`, `key`, `rows_examined_per_scan`, depth).

On MariaDB it SHALL return `totalCost` absent and SHALL map from the `query_block`: for each `table` block `rowsOut = ceil(rows * filtered / 100)` (`filtered` is `100` when absent); `planRows` is `rowsOut` of the last `table` block in plan order, `0` when there is none; `heldRows` is the largest `rowsOut` among the `table` blocks nested inside a `filesort`, `temporary_table` or `duplicates_removal` block, `0` when there is none; `nodes` (only with `options.nodes`) are the `table` blocks in plan order with `type` the `access_type`, `relation` the `table_name`, `index` the `key`, `rows` the `rowsOut`, `cost` `0` and the nesting `depth`. The `r_rows`, `r_filtered` and `r_total_time_ms` fields (they exist only with `ANALYZE`) SHALL NOT be read. An answer with no `query_block`, or with a `rows` or `filtered` that is not a finite non-negative number, SHALL be `estimate_unavailable`. If the spike of task 2.1 shows that these fields do not have one shape on MariaDB 10.11 and 11.8, MariaDB SHALL have no `estimate`, and the source view SHALL say so (see `sources-api`).

#### Scenario: Ignored until implemented

- **WHEN** `execute` of the MySQL adapter is called with `guard` `{ maxCost: 1, maxRows: 1, explainTimeoutMs: 3000 }` before `estimate` exists
- **THEN** the query runs as without it and no `EXPLAIN` is sent

#### Scenario: The MySQL mapping (task group 5)

- **GIVEN** the `EXPLAIN FORMAT=JSON` output of a full-table sorted query, a `LIMIT 5` query and a grouped query captured from MySQL 8.4 as fixtures
- **WHEN** they are mapped
- **THEN** `totalCost` is the `query_cost` as a number, `heldRows` is the rows of the sorted input (and `0` for the `LIMIT 5` query without a sort), and no table, index or column name appears in any message, log line or audit entry (they are only in `nodes`, which stays in the process)

#### Scenario: The MariaDB mapping, rows only

- **GIVEN** the `EXPLAIN FORMAT=JSON` output of the same three queries captured from MariaDB 10.11 and 11.8 as fixtures, and a table block with `rows` `1000` and `filtered` `25`
- **WHEN** they are mapped
- **THEN** `totalCost` is absent, `heldRows` is the `rowsOut` of the table inside the `filesort` or `temporary_table` block (`0` for the query with no sort), that table block has `rowsOut` `250`, the shape is the same on both versions, and no name appears outside `nodes`

#### Scenario: An unexpected answer

- **WHEN** the output has no `query_block`, or a `rows` of `"many"`, or a negative `filtered`
- **THEN** `estimate` rejects with `estimate_unavailable` and the guard treats it as an estimate that cannot be had

#### Scenario: The guard with no cost

- **GIVEN** a MariaDB source, `QUERY_MAX_COST` `1` and `QUERY_MAX_ESTIMATED_ROWS` `100`, and a sorted query over a table of 10 000 rows
- **WHEN** the widget runs
- **THEN** the run is refused for the held rows (`reason` `rows`), and a query with no sort over the same table is not refused for cost, because no cost is compared

#### Scenario: Nothing executes

- **WHEN** `estimate` runs on a CI server
- **THEN** the server's `Com_select` for the table's rows and the `Handler_read_rnd_next` counter do not change because of it, and `EXPLAIN ANALYZE` and `ANALYZE` appear in no string of the adapter
