## ADDED Requirements

### Requirement: Query details name the two steps

For `sum_last`, Aggregation SHALL read "Sum per day, last day of each <bucket>" ("last day of the period" with no bucket), and `queryDetails` "sum of <field> per day, last day of each <bucket> as <alias>". Labels follow #1106.

#### Scenario: By month

- **WHEN** a query has `sum_last` of `mrr_usd` and the dimension `date` by `month`
- **THEN** Aggregation reads "Sum per day, last day of each month"

#### Scenario: No bucket

- **WHEN** the query has `sum_last` and no time dimension
- **THEN** Aggregation reads "Sum per day, last day of the period"

#### Scenario: A flow

- **WHEN** the measure is `sum`
- **THEN** Aggregation reads "Sum of <label>" as before
