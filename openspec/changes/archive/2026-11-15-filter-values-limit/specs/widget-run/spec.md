## ADDED Requirements

### Requirement: A Filter reports how many values it has when its list is cut

The run result of a widget whose component is `Filter` SHALL carry `valuesTotal`, the number of distinct non-null values of its dimension's column under the Filter's own conditions, only when the run returned as many rows as the query's `limit`. It SHALL be computed by one extra single-row `count(DISTINCT <column>)` in the same source call, within the run's remaining time, as the other run facts are; a failure or no time left SHALL leave it out and SHALL NOT fail the run. The query that ran, its SQL, its parameters and its audit row SHALL NOT change. A column the source hides SHALL NOT be counted. A run that returned fewer rows than the limit SHALL NOT carry it.

#### Scenario: More values than the limit

- **WHEN** a Filter with limit 50 on a column of 312 distinct values runs
- **THEN** the result has 50 rows and `valuesTotal` 312

#### Scenario: Exactly the limit

- **WHEN** a Filter with limit 50 on a column of exactly 50 distinct values runs
- **THEN** `valuesTotal` is 50, equal to the listed values, and no note follows

#### Scenario: Fewer than the limit

- **WHEN** a Filter with limit 50 on a column of 4 distinct values runs
- **THEN** the result has no `valuesTotal` and no extra query ran

#### Scenario: The count fails

- **WHEN** the extra query fails or runs out of time
- **THEN** the run succeeds with its rows and no `valuesTotal`
