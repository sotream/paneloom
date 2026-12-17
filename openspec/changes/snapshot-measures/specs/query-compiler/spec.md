## ADDED Requirements

### Requirement: Compile sum_last

`compile` SHALL write `sum_last` as: the sum of `field` per group and per day of `dateField` (rows with no date left out), then for each group of the query's dimensions only the latest day. `capabilities.features.windowFunctions` false SHALL fail `unsupported_capability`. The result is one `SELECT`; the output column is a `number`.

#### Scenario: Daily MRR over three regions

- **GIVEN** a table `metrics(date, region, mrr)` with rows on 2026-09-30 (EU 9, US 19, APAC 4), 2026-10-30 (10, 20, 5), 2026-10-31 (11, 21, 6), 2026-11-15 (12, 22, 7) and 2026-11-16 (13, 23, 8)
- **WHEN** `sum_last` of `mrr` by `date` is run with the dimension `date` by `month`, oldest first
- **THEN** the rows are September 32, October 38 (the sum over regions on 31 Oct) and November 44 (the sum on 16 Nov)

#### Scenario: A flow beside it is a different widget

- **WHEN** the same data is run with `sum` of `mrr` by month
- **THEN** October is 73 (the sum of every October row, 35 + 38), and the two results differ

#### Scenario: Grouped by region

- **GIVEN** the rows above, but EU has no row on 2026-10-31
- **WHEN** `sum_last` of `mrr` is run by month and `region`
- **THEN** October EU is 10 (its own last day, 30 Oct), US 21 and APAC 6

#### Scenario: No dimensions

- **WHEN** `sum_last` of `mrr` runs with no dimension and the filter `date` between 2026-10-01 and 2026-10-31
- **THEN** the one row is 38

#### Scenario: Both dialects, no injection

- **WHEN** the scenarios run on Postgres and on MySQL 8.4
- **THEN** the results are equal, every value is a parameter, the SQL check accepts the text, and the hostile corpus is still refused

#### Scenario: Window functions off

- **WHEN** the adapter's `features.windowFunctions` is false
- **THEN** compile fails with `unsupported_capability` at `/measures/0/agg`
