## ADDED Requirements

### Requirement: A run is refused when it is too expensive

The run route `POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL pass the cost guard to `execute` for the widget's query and for each of its extra aggregates (`runExtras`), with `maxCost` from `QUERY_MAX_COST`, `maxRows` from `QUERY_MAX_ESTIMATED_ROWS` and `explainTimeoutMs` from `EXPLAIN_TIMEOUT`, in the same source call and read-only session as the query. This holds for every widget, a Filter's value-list run and a date-range Filter's aggregate included. When `execute` rejects the widget's own query with `too_expensive`, the route SHALL answer `422` `{ "error": "query_too_expensive", "message": <sentence>, "reason": "rows" | "cost", "estimated": <integer>, "limit": <integer> }` and SHALL send no other query to the source. The `message` SHALL be exactly "This query is expected to sort or group about <N> rows. The limit is <L>. Narrow the period or add a filter." for `rows` and "This query is expected to be very heavy for the data source (estimated cost about <N>; the limit is <L>). Narrow the period or add a filter." for `cost`, with `<N>` and `<L>` written as an integer below 1 000, else with a unit ("850 thousand", "1.2 million", "12 million", "1.5 billion", at most two significant digits after rounding down to the unit). The answer SHALL NOT hold the plan, a node type, a table or index name, the SQL, or any value. The refusal writes one audit entry of kind `run` and status `refused` (see `audit-log`), counts `paneloom_query_guard_total{result="refused"}`, and the run's slots are released. The refusal is deterministic for the same statistics, limits, widget and filters; it is not retried by the server.

A refused extra aggregate SHALL be skipped like any other failed extra: the run answers `200` without that fact, and `paneloom_query_guard_total{result="refused_extra"}` counts it. The estimate is not cached: every run asks again. The check sits inside the run deadline (`QUERY_TIMEOUT` plus 20 seconds), which is unchanged. An estimate that times out ends the run as `504` `query_timeout` (audit `timeout`); an estimate that cannot be read does not fail the run (the query runs; `paneloom_query_guard_total{result="unavailable"}` counts it and the log says `cost guard unavailable` at most once a minute per source, without SQL). With `QUERY_MAX_COST` and `QUERY_MAX_ESTIMATED_ROWS` both `0` no `EXPLAIN` is sent. A guarded run that passes answers exactly as before.

#### Scenario: A heavy sorted table

- **GIVEN** a source table of 200 000 analysed rows, `QUERY_MAX_COST=1000`, and a DataTable over it ordered by an unindexed column with `limit` 100
- **WHEN** the widget is run
- **THEN** the status is `422`, `error` is `query_too_expensive`, `reason` is `cost`, `estimated` is above 1000, `limit` is `1000`, `message` matches the cost sentence, the source received no `DECLARE` and no extra query, and the body holds neither the table name nor the word `Seq Scan`

#### Scenario: Rows

- **GIVEN** the same widget and `QUERY_MAX_COST=0`, `QUERY_MAX_ESTIMATED_ROWS=100000`
- **WHEN** it is run
- **THEN** the answer is `422` with `reason` `rows`, `limit` `100000`, and the message "This query is expected to sort or group about 200 thousand rows. The limit is 100 thousand. Narrow the period or add a filter."

#### Scenario: A narrower filter passes

- **GIVEN** the refused widget, and a dashboard date-range filter that selects 1 000 of the rows through an index
- **WHEN** it is run with the filter
- **THEN** the answer is `200` with the rows

#### Scenario: A limit makes a cheap plan

- **GIVEN** a DataTable over the same table with `limit` 100 and no `orderBy`, and the limits of the first scenario
- **WHEN** it is run
- **THEN** the answer is `200`

#### Scenario: A Filter's list

- **GIVEN** a Filter widget over a column of the 200 000-row table whose distinct values need a sort of all rows, and `QUERY_MAX_ESTIMATED_ROWS=100000`
- **WHEN** it is run
- **THEN** the answer is `422` `query_too_expensive`

#### Scenario: A refused extra

- **GIVEN** a widget whose own query passes and whose data-bounds extra (an unindexed date column, no filter) is over `QUERY_MAX_COST`
- **WHEN** it is run
- **THEN** the answer is `200` with no `dataBounds`, the audit entry is `ok`, and `paneloom_query_guard_total{result="refused_extra"}` is 1

#### Scenario: Off

- **GIVEN** `QUERY_MAX_COST=0` and `QUERY_MAX_ESTIMATED_ROWS=0`
- **WHEN** a run is made on a source that records its statements
- **THEN** no `EXPLAIN` statement was sent and the answer is as before the change

#### Scenario: The estimate times out

- **GIVEN** a lock that blocks planning and `EXPLAIN_TIMEOUT=1`
- **WHEN** a widget is run
- **THEN** the answer is `504` `query_timeout` within `QUERY_TIMEOUT` plus 20 seconds, the audit entry is `timeout`, and the slot is released

#### Scenario: An unreadable estimate opens

- **GIVEN** a source whose `EXPLAIN` fails with an unexpected SQLSTATE
- **WHEN** a widget is run twice within a minute
- **THEN** both answer `200`, `paneloom_query_guard_total{result="unavailable"}` is 2, and the log has one line `cost guard unavailable`, with no SQL

#### Scenario: Viewers see it too

- **WHEN** a `viewer` runs the refused widget
- **THEN** the answer is the same `422`

#### Scenario: A CSV source

- **GIVEN** a CSV source of 1 000 000 rows and the default limits
- **WHEN** its heaviest widget is run
- **THEN** the answer is `200`
