## ADDED Requirements

### Requirement: The sum_last measure

A measure MAY be `{ "agg": "sum_last", "field", "dateField", "alias" }` (optional `table`): `field` a number column, `dateField` a date or timestamp column of the same table. Every measure of such a query SHALL be `sum_last` with the same `dateField`; no `hour` bucket.

#### Scenario: A valid snapshot measure

- **WHEN** a LineChart has `sum_last` of `mrr_usd` with `dateField` `date` and the dimension `date` by `month`
- **THEN** the widget validates

#### Scenario: Missing or wrong date field

- **WHEN** `sum_last` has no `dateField`, or `dateField` names a text column
- **THEN** validation fails, at `/measures/0/dateField` for the first and with `type_mismatch` for the second

#### Scenario: Mixed with another measure

- **WHEN** a query has `sum_last` of `mrr_usd` and `sum` of `signups`
- **THEN** validation fails with `invalid_query` at `/measures/1/agg`

#### Scenario: Hour bucket

- **WHEN** the query has `sum_last` and a dimension bucketed by `hour`
- **THEN** validation fails with `invalid_query`

#### Scenario: Old widgets

- **WHEN** a dashboard saved before this change, with `sum` measures, is validated
- **THEN** it is valid and its measures mean what they meant
