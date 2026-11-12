## ADDED Requirements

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
