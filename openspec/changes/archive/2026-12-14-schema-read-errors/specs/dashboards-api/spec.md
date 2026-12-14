## MODIFIED Requirements

### Requirement: Run a widget

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` (no body needed) SHALL compile the widget's `query` with the adapter of its source against the live schema, execute it read-only with the limits `QUERY_TIMEOUT` seconds and `QUERY_MAX_ROWS` rows, and answer `200` `{ widgetId, columns, rows, rowCount, truncated, durationMs, sql, params }`: the fields of the group 3 `QueryResult`, and the compiled `sql` and `params` that were executed (the same text and values, so the user can read the query behind a number). Answers: `404` `dashboard_not_found` or `widget_not_found`; `422` `query_rejected` when compiling fails (the message carries the `DataError` code); `504` `query_timeout` when the time limit hits; `502` `source_unreachable`; `502` `source_error` when the source fails on the schema read for another reason than a connection or the time limit (the schema read of a run maps as “Schema read failures” of `sources-api` says; `504` `query_timeout` covers its time limit too); when the client has gone nothing is answered. The request closing before the end SHALL cancel the running query on the source. The executed SQL SHALL be a single `SELECT` on a connection that is read-only.

#### Scenario: KPI

- **GIVEN** a dashboard of `D` and the `leads` table loaded with the suite's rows
- **WHEN** `POST .../widgets/leads-total/run` is sent
- **THEN** the status is `200`, `rows` has one row whose single measure equals the number of rows in `leads`, `truncated` is `false`, `sql` starts with `SELECT`, and `params` is an array

#### Scenario: SQL is the executed SQL

- **WHEN** the same widget is run, and `sql` and `params` of the answer are executed by the suite on its own connection
- **THEN** the result equals `rows`

#### Scenario: Row cap

- **GIVEN** a service with `QUERY_MAX_ROWS=3` and a table widget over more than 3 rows
- **WHEN** it is run
- **THEN** `rows` has 3 entries, `rowCount` is `3` and `truncated` is `true`

#### Scenario: Timeout

- **GIVEN** a service with `QUERY_TIMEOUT=1` and a widget whose query takes longer than 1 second on the source (a table with a slow view)
- **WHEN** it is run
- **THEN** the status is `504` `query_timeout` within 3 seconds and no query of the service is left running on the source a second later

#### Scenario: Cancel

- **WHEN** a slow run is started on a real socket and the socket is destroyed after 200 ms
- **THEN** within 2 seconds no query of the service is left running on the source

#### Scenario: Unknown widget

- **WHEN** `.../widgets/nope/run` is sent
- **THEN** the status is `404` `widget_not_found`

#### Scenario: Read-only

- **GIVEN** a source registered with a role that can write
- **WHEN** a widget of that source is run
- **THEN** the data in the source is unchanged afterwards, and a statement that tries to write, run by the suite through the same adapter, fails
