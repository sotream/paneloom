# unusual-rows Specification

## Purpose
Which rows of a widget are unusual (dated after today and the like), how code finds them and what the widget says about them.

## Requirements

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

### Requirement: A repeated value made of nines

A value of a number column SHALL be reported when it is an integer of 4 to 9 digits, all nines, at least 2 rows of the table hold it, and it is at least 10 times the largest value of the column that is not such a number. When no other value is above 0, nothing SHALL be reported. The check SHALL run on the base-table columns of the widget's `avg` and `sum` measures, never a hidden one.

#### Scenario: 99999 minutes

- **GIVEN** 4 rows hold 99999 in `first_response_minutes` and the largest other value is 2,880
- **THEN** 99999 is reported with 4 rows

#### Scenario: Not far above

- **GIVEN** 2 rows hold 9999 and the largest other value is 8,000
- **THEN** nothing is reported

#### Scenario: One row

- **GIVEN** one row holds 99999
- **THEN** nothing is reported

### Requirement: The run result carries unusual rows

A run of a widget that is not a `Filter` MAY carry `unusual`: a list of `{ kind: "after_today", column, count, from, to }` and `{ kind: "nines", column, value, count, agg }`, with `count` over the rows that the widget's query and filters read, and only entries with `count` above 0. At most one date column and two number columns SHALL be checked per run.

#### Scenario: A filter leaves the rows out

- **WHEN** the widget's filters exclude every future row
- **THEN** there is no `after_today` entry

#### Scenario: Clean data

- **WHEN** there is nothing unusual
- **THEN** the result has no `unusual` field

### Requirement: The checks never fail a run

The checks SHALL be read-only aggregate queries inside the run's source call, after the main query, with its row limit and abort signal and only the time left of the run's timeout. They SHALL take no budget unit and write no audit row. A check that fails or is skipped SHALL leave its entry out. Nothing of the result SHALL be sent to a model, and `sql`, `displaySql` and `params` SHALL stay those of the widget's query.

#### Scenario: No time left

- **WHEN** the main query used almost all of the timeout
- **THEN** the run returns without `unusual`
