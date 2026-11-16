## REMOVED Requirements

### Requirement: A Filter reports how many values it has when its list is cut

The `valuesTotal` fact and its extra query (from `filter-values-limit`) are removed. A cut list is reported by `truncated`, see below.

## ADDED Requirements

### Requirement: A Filter's run is ordered A to Z and asks for one value more than its limit

The run and copy endpoints SHALL compile the query of a `Filter` with `ORDER BY <its dimension alias> ASC` (whatever `orderBy` is stored; the stored query SHALL NOT change) and with `LIMIT limit + 1`, and SHALL return at most `limit` rows. When the database returned more than `limit` rows, or the server's own row cap was reached, the result SHALL carry `truncated: true`; otherwise it SHALL NOT. The `sql`, `displaySql`, `params` and the audit row SHALL be what ran, with the extra row in the limit parameter. A widget that is not a Filter SHALL be compiled as before.

#### Scenario: A cut list

- **WHEN** a Filter with limit 50 on a column of 312 distinct values runs
- **THEN** the result has 50 rows, the first 50 values in ascending order, and `truncated` is true

#### Scenario: Exactly the limit

- **WHEN** a Filter with limit 50 on a column of exactly 50 distinct values runs
- **THEN** the result has 50 rows and `truncated` is false

#### Scenario: The model's order is not used

- **WHEN** a stored Filter has `orderBy` by its dimension descending
- **THEN** the SQL that ran has `ORDER BY ... ASC` and the stored query still says descending

#### Scenario: The maximum limit

- **WHEN** a Filter has limit 10000
- **THEN** the database is asked for 10001 rows, at most 10000 are returned and `truncated` follows the extra row or the server's cap

#### Scenario: The SQL is true

- **WHEN** Copy SQL is used on a Filter with limit 50
- **THEN** it carries `SELECT DISTINCT`, `ORDER BY ... ASC` and the limit parameter 51
