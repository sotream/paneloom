## MODIFIED Requirements

### Requirement: Rows dated after today

A row SHALL be “dated after today” when its value in a `date` or `timestamp` column is on a later day than the current UTC day. The check SHALL run in code on such columns of the base table that the widget's query reads as a dimension or a filter field. A `KpiCard` whose query reads none SHALL be checked on the first such column of the same table that another widget of the dashboard, not a `Filter`, reads. A hidden column SHALL NOT be checked.

#### Scenario: Three future tickets

- **GIVEN** today is 27 Dec 2026 and 3 tickets have `created_at` from 5 to 7 Jan 2027
- **WHEN** a chart of tickets per month is run
- **THEN** the result reports 3 rows after today, from 2027-01-05 to 2027-01-07

#### Scenario: A time today

- **WHEN** a timestamp is later today than now
- **THEN** it is not after today

#### Scenario: A KPI that does not read the date

- **GIVEN** a KPI “Number of tickets” with no date and a chart of tickets per month on the same dashboard
- **WHEN** the KPI is run and 3 tickets have a future `created_at`
- **THEN** its result has the `after_today` entry of `created_at` with `count` 3, under the KPI's own filters

#### Scenario: No other widget reads the date

- **GIVEN** the same KPI, `due_date` holds future dates and no widget of the dashboard reads `due_date`
- **THEN** its result has no `after_today` entry
