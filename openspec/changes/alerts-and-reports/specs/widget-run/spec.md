## ADDED Requirements

### Requirement: The run path serves jobs

The function that runs a widget's query for a caller (`executeWidget`) SHALL accept a caller that is not an HTTP request: its first two parameters SHALL be replaced by one value carrying the trace id, the actor and a way to register an abort callback; the run and export routes build it from the request (a closed connection aborts the work, as today) and the scheduler builds it from the job's service actor and its shutdown signal. Its option `kind` SHALL accept `alert` and `report` besides `run` and `export`. This change SHALL NOT alter the run slots, the source budget, the run deadline, introspection with hidden columns, the cost guard, the row cap, the audit entry or the error mapping, so every check that applies to a person's run applies to a job's. This is the only edit of the function; it SHALL ship first, alone, with the existing tests of the run and export routes passing unchanged.

#### Scenario: No change for people

- **WHEN** the existing run and export tests run after the refactor
- **THEN** they pass unchanged, and a closed connection still aborts the source query

#### Scenario: A job takes every check

- **GIVEN** a job whose widget reads a hidden column, a job whose query is over the cost threshold, and a job on a source whose budget is spent
- **WHEN** they fire
- **THEN** they end with `column_hidden`, `query_too_expensive` and `budget_exceeded`, each with its audit entry of kind `alert` or `report`, exactly as a person's run would end

### Requirement: The number a card shows is one function

`@paneloom/catalog` SHALL export `readingNumber(widget, result, options?)` (the number a `KpiCard` shows, and the number of a named measure of a `LineChart` at its last or previous bucket, with the rows in time order; `null` for no data; the failure reasons `not_numeric`, `truncated`, `measure_gone`) and `formatReading(value, format, options)` (the rules of the frontend's `formatValue`). A test SHALL run the frontend's `kpiValue` and `formatValue` cases through them and compare the strings.

#### Scenario: Same number as the card

- **GIVEN** a card with a time bucket whose rows are given out of order
- **WHEN** `readingNumber` and the frontend's `kpiValue` read them
- **THEN** both give the measure of the last row in time order
