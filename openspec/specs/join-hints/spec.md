# join-hints Specification

## Purpose
TBD - created by archiving change fk-joins. Update Purpose after archive.

## Requirements

### Requirement: The guard's limits apply to joined queries and a missing index only advises

A widget run whose query has joins SHALL go through the cost guard exactly as any run does (`query-cost-guard`): the estimate is of the joined statement, `QUERY_MAX_COST` and `QUERY_MAX_ESTIMATED_ROWS` are compared with its `totalCost` and `heldRows`, each extra aggregate is guarded, and a refusal is `422 query_too_expensive` with the numbers and the sentence of the guard, unchanged. A missing index SHALL NOT refuse a query, produce a different status, or change `reason`, `estimated`, `limit` or `message`. The guard SHALL send no `EXPLAIN` for the hint: when the query has joins and `QUERY_INDEX_HINT_ROWS` is not 0, the backend sets `guard.nodes` and the nodes of the one estimate are used.

#### Scenario: A nested loop over a large unindexed child is refused by cost

- **GIVEN** a 200 000-row child table with no index on its key, a parent filtered to one row, `QUERY_MAX_COST` set below the plan's cost
- **WHEN** a joined widget is run
- **THEN** the answer is `422 query_too_expensive` with `reason` `cost`, the source received no `DECLARE`, and the body carries `hints` (below) besides the usual fields

#### Scenario: No refusal for a missing index alone

- **GIVEN** the same query within both limits
- **WHEN** it is run
- **THEN** the answer is `200` with the rows, and `hints` has the index

#### Scenario: One estimate

- **WHEN** a joined run with hints on is made and the source's statements are recorded
- **THEN** exactly one `EXPLAIN` is sent for the main query (and one for each guarded extra), as without hints

### Requirement: The index advice

`indexAdvice(resolvedJoins, relations, nodes, hintRows)` SHALL be a pure function of its arguments, in `@paneloom/data`, returning `{ table, columns, rows }[]`: for each resolved join whose relation has `childIndexed === false`, one entry when some node of `nodes` has `fullScan: true`, a `relation` equal to the relation's `from` table and `rows >= hintRows`. `table` and `columns` are the `from` table and its key columns as in the schema, `rows` the largest `rows` of the matching nodes rounded down; at most one entry per `(table, columns)`, in join order, at most 4. It SHALL NOT read `type`, `index` or `cost` of a node and SHALL NOT return a name from a plan: it only uses the nodes' `relation` to match a table of the query and their `rows`. A relation with `childIndexed: true`, an empty `nodes`, a `hintRows` of 0 or a plan whose full scans are all smaller than `hintRows` SHALL give nothing.

The advice is a heuristic and the text that shows it SHALL say "may" (see `widget-inspector`): a full scan is also what an aggregate over a whole table does.

#### Scenario: A large unindexed child

- **GIVEN** a join `orders` to `customers` with `childIndexed: false`, and a node `{ type: "Seq Scan", relation: "orders", rows: 4000000, fullScan: true }`, `hintRows` 100000
- **WHEN** `indexAdvice` is called
- **THEN** the result is `[{ table: "orders", columns: ["customer_id"], rows: 4000000 }]`

#### Scenario: An indexed key, a small table, a zero threshold

- **WHEN** the relation has `childIndexed: true`, or the node has 5000 rows, or `hintRows` is 0
- **THEN** the result is `[]`

#### Scenario: A self-join

- **WHEN** the relation is `employees` to `employees` and both scans are of `employees`
- **THEN** one entry is returned

### Requirement: Suggested SQL

`@paneloom/data` SHALL export `suggestIndexSql(dialect, namespace, advice)` and `suggestViewSql(dialect, namespace, schema, spec, resolvedJoins)`, pure functions that return the text of `Dialect.createIndex` and `Dialect.createView`, or `undefined` when no safe text can be made. The view text SHALL be `createView` of `SELECT <columns> FROM <ns>.<base> LEFT JOIN ...` where the `FROM` and joins are the compiler's own, the columns are the non-hidden columns the spec uses (measures, dimensions, conditions) with a joined column written `<join name>.<column> AS <join name>_<column>`, no `WHERE`, no aggregate and no `LIMIT`. Both texts SHALL begin with the comment line "-- Suggested by Paneloom. Review it before you run it. Paneloom never runs it." (the index text then has the dialect's own first comment line). The generated names SHALL be `<table>_<columns joined by _>_idx` and `<base>_with_<joined names joined by _>`, spaces turned into `_`, cut to 63 characters with the first 8 hexadecimal characters of the SHA-256 of the full name appended when cut.

Safety, all of which are tested:

- Every identifier in the text (schema, tables, columns, join names, generated names) SHALL be quoted by the dialect's `quote` with a quote character doubled, and SHALL match `^[\p{L}\p{N}_$][\p{L}\p{N}_$ -]{0,62}$` (Unicode letters and digits, `_`, `$`, space and hyphen, no leading space or hyphen); when any does not, or two generated column names collide, the function SHALL return `undefined`. A control character, a bidirectional or zero-width character, a quote, a backtick, a semicolon, a backslash, a comment marker and a line break in an identifier therefore never reach the text.
- The text SHALL be built from introspected identifiers and counts only: never from a model answer, a request, a `via`, a constraint name or a plan name.
- A hidden column SHALL NOT appear: the view's columns come from a spec that the compiler has already accepted.
- No function of this module SHALL take or import a connection, a pool or an adapter, and the text SHALL be returned, never sent.

#### Scenario: The index text

- **GIVEN** the advice for `orders (customer_id)` in namespace `shop`, Postgres
- **WHEN** `suggestIndexSql` is called
- **THEN** the text is the two comment lines then `CREATE INDEX CONCURRENTLY IF NOT EXISTS "orders_customer_id_idx" ON "shop"."orders" ("customer_id");`

#### Scenario: The view text

- **GIVEN** the widget of "revenue by region" (orders joined to customers)
- **WHEN** `suggestViewSql` is called
- **THEN** the text holds the comment, then `CREATE VIEW "shop"."orders_with_customers" AS SELECT "orders"."amount", "customers"."region" AS "customers_region" FROM "shop"."orders" LEFT JOIN "shop"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id";` with no `WHERE` and no aggregate

#### Scenario: Hostile identifiers

- **GIVEN** tables, columns and schemas named `x"; DROP TABLE t; --`, `a` followed by a line break, `a` followed by U+202E, `a`b`, `a;b`, and a 64-character name
- **WHEN** either function is called with each
- **THEN** each result is `undefined`, and a name with a space, a hyphen or Cyrillic letters (`Order Items`, and a table named in Cyrillic) gives a text with it quoted

#### Scenario: A long name

- **WHEN** the generated index name would exceed 63 characters
- **THEN** it is 63 characters long, ends with 8 hexadecimal characters, and is the same on every call

#### Scenario: A hidden column is not in the view

- **GIVEN** `customers.tax_id` hidden and a spec that does not use it
- **WHEN** `suggestViewSql` is called
- **THEN** the text does not contain `tax_id`

#### Scenario: Never executed

- **WHEN** the repository is searched for a call that passes the result of these functions, `createIndex` or `createView` to `execute`, `query`, `estimate` or any route, and when `assertSingleSelect` and the read-only layers are given each text
- **THEN** there is none, `assertSingleSelect` refuses each, and a `BEGIN READ ONLY` session refuses the statement

### Requirement: The run answer and the refusal carry hints

The run route SHALL add `hints` to its `200` answer and to the `422 query_too_expensive` body when the widget has joins, `hints` are not off (`QUERY_INDEX_HINT_ROWS` is not 0) and there is something to say, and SHALL NOT add the key otherwise. `hints` SHALL be `{ indexes?: { table, columns, rows, sql }[], view?: { sql } }`: `indexes` from `indexAdvice` with the text of `suggestIndexSql` (an entry whose text is `undefined` is left out), at most 4; `view` only in the `422` body and only when `suggestViewSql` has a text. `table` and `columns` are names that the widget's own `sql` contains; `rows` is a rounded count; `sql` is at most 4000 characters (a longer view is left out). The route SHALL NOT put in the body, the audit entry, a log line or a metric label a node type, a plan, an index name or a table the query does not name. `paneloom_join_hints_total{kind="index"}` SHALL count a run (or a refusal) that carried an index entry and `{kind="view"}` one that carried a view, each once. The export route and the copy route SHALL NOT add `hints`.

#### Scenario: A run with an index hint

- **GIVEN** the 200 000-row unindexed child and `QUERY_INDEX_HINT_ROWS=1000`
- **WHEN** the widget is run
- **THEN** the answer has `hints.indexes` with one entry whose `sql` is the index text, no `view`, and `paneloom_join_hints_total{kind="index"}` rose by 1

#### Scenario: A refusal with a view

- **WHEN** the same widget is refused as too expensive
- **THEN** the `422` has the usual fields and `hints.view.sql` is the view text, and the numbers and the message are as without hints

#### Scenario: No joins, no hints

- **WHEN** a widget with no join is run, or refused
- **THEN** the body has no `hints` key

#### Scenario: Off

- **GIVEN** `QUERY_INDEX_HINT_ROWS=0`
- **WHEN** a joined widget is run
- **THEN** the guard asks for no nodes, the body has no `hints`, and the counter does not move

#### Scenario: Nothing of the plan leaks

- **WHEN** a hinted run is made over a table named `CANARY-TABLE` with an index named `CANARY-INDEX`
- **THEN** neither `Seq Scan`, `Hash Join` nor `CANARY-INDEX` is in the body, the audit row, the log or `/metrics`; the table name appears only where the widget's own `sql` has it
