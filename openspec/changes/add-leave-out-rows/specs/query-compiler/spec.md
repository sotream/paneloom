## ADDED Requirements

### Requirement: Left-out rows are a condition of the query

For each leave-out entry of the schema on the query's base table, the compiler SHALL add to `WHERE`, joined with `AND`, a condition that drops the matching rows and keeps `NULL`: for a date limit `col IS NULL OR col <= day` (the whole day on a timestamp), for numbers `col IS NULL OR col NOT IN (…)`. Values SHALL be parameters. It applies also to a query with no filter and to `sum_last`, in PostgreSQL and MySQL.

#### Scenario: NULL is kept

- **GIVEN** a leave-out of 99999 and a row with `NULL`
- **WHEN** rows are counted
- **THEN** the `NULL` row is counted and the 99999 rows are not

#### Scenario: No entry

- **WHEN** the schema has no leave-out entry
- **THEN** the SQL is byte-equal to before
