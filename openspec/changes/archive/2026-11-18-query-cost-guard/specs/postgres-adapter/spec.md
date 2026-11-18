## ADDED Requirements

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
