## ADDED Requirements

### Requirement: A date-only end on a timestamp column includes the whole day

When a `between` filter is on a column of logical type `timestamp` and its end bound is a date-only string (`YYYY-MM-DD`), the compiler SHALL write the condition as `"<column>" >= $n AND "<column>" < $m`, with the start bound unchanged and the end bound replaced by the next calendar day (computed in UTC, as a bound parameter). It SHALL NOT change a `between` on a `date`, `number` or other column, a `between` whose end bound carries a time, a `between` whose end is `9999-12-31`, or any other operator. The query spec, the validator, Query details, "What it shows" and Copy for AI text SHALL NOT change: the period still reads "from <start> to <end>".

#### Scenario: The last day is included

- **WHEN** a query filters `created_at` (a timestamp column) `between ["2025-02-01", "2025-02-28"]` and a row has `created_at` `2025-02-28 15:30:00`
- **THEN** the SQL is `"created_at" >= $1 AND "created_at" < $2` with parameters `2025-02-01` and `2025-03-01`, and the row is in the result

#### Scenario: Month and year ends and leap days

- **WHEN** the end bound is `2025-12-31` or `2024-02-28`
- **THEN** the second parameter is `2026-01-01` or `2024-02-29`

#### Scenario: Unchanged cases

- **WHEN** the column is a `date`, or the end bound is `2025-02-28T23:59:59`, or the bounds are numbers, or the end is `9999-12-31`
- **THEN** the SQL is `"<column>" BETWEEN $n AND $m` with the values as given

#### Scenario: The text stays human

- **WHEN** the same query is described
- **THEN** the period reads "from 2025-02-01 to 2025-02-28", and Copy for AI shows the compiled SQL for reading

#### Scenario: Placeholders stay in order

- **WHEN** a query has another filter before and after the `between`
- **THEN** the parameter numbers follow the order of the conditions and every value is still a bound parameter
