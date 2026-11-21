## MODIFIED Requirements

### Requirement: Distinct counts

With `distinct: true` each column that is not `other` and not hidden SHALL get an estimate when it is the first column of an index: the largest `information_schema.STATISTICS.CARDINALITY` of an index with `SEQ_IN_INDEX` 1 on it. A column with no estimate, or with an estimate from 25 to 100, SHALL be counted exactly up to 51 distinct values with ``SELECT count(*) FROM (SELECT DISTINCT `c` FROM `db`.`t` WHERE `c` IS NOT NULL LIMIT 51) AS s``, for at most 40 columns, 2 seconds each and 10 seconds in all; a count that fails leaves the estimate as it was. `distinct` is `n` when `n` is below 51 and `max(n, estimate)` otherwise. No value leaves the source. The distinct counts SHALL NOT read `TABLE_ROWS`. Only the data checks of `quality-signals` (with `signals: true`) read it, as the row estimate of a table above 100 000 rows, never as a distinct count.

#### Scenario: Counts

- **GIVEN** the fixture and a table whose column `status` has 7 values and is not indexed, and a column `code` with 300 values that is the first column of an index that has been analysed
- **WHEN** `introspect(conn, { distinct: true })` is called
- **THEN** `status` has `distinct` `7`, `code` has `distinct` of about 300 (from the statistics), and a hidden column has none

#### Scenario: Stale statistics

- **GIVEN** an index whose statistics say 3 distinct values while the column has 60
- **WHEN** it is introspected with `distinct: true`
- **THEN** the exact count is not run for it (3 is below the band), and the docs say the estimate can be stale, so the filter rule may treat it as a small list; the test records this as the known limit

#### Scenario: Distinct counts alone do not read the row estimate

- **WHEN** `introspect(conn, { distinct: true })` is called without `signals`
- **THEN** no statement reads `TABLE_ROWS`
