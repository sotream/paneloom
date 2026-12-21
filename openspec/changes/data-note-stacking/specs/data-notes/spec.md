## MODIFIED Requirements

### Requirement: Notes for partial buckets and missing values

A `LineChart` whose run result has `partialBuckets` with `first` or `last` true SHALL show a `DataNote` with no action that says it in words with the data's dates: "Last <bucket> is partial · data until 25 Mar", "First <bucket> is partial · data from 12 Jan", or, when both ends are cut, "First and last <bucket>s are partial · data 12 Jan – 25 Mar" (an en dash between the dates, no "from" or "until"; dates as "12 Jan", the year added when the data crosses a calendar year). The chart marks the partial ends itself (a dashed segment and a hollow point, see `line-chart`); the note SHALL stay. A widget whose run result has `missing` entries SHALL show, for each of the first two, "<missing> of <total> rows have no <label>" with grouped digits: as the `note` of a `KpiCard` and as a `DataNote` under a `LineChart`, `BarChart` or `DataTable`, stacked with the widget's other notes. The noun SHALL be "rows" (no table has a human name for its records). The label SHALL be, on a `DataTable`, the `label` of the column that shows the first measure of the query with that field, as written; on a `LineChart` and a `BarChart` the same stored label where one exists; with no stored label, and always on a `KpiCard` (its `title` is free text and is never the label of a column), `humanColumn` of the field (`readable-names`: "MRR, $" for `mrr_usd`, "Amount" for `amount`), never the raw name. Nothing SHALL be shown when `missing` is empty or absent.

#### Scenario: A KPI names the column, not its title

- **WHEN** a `KpiCard` titled "Leads" sums `amount` over 3,436 rows and 9 have none
- **THEN** its note reads "9 of 3,436 rows have no Amount", not "9 of 3,436 rows have no Leads"

#### Scenario: A KPI with missing values

- **WHEN** a `KpiCard` titled "Monthly revenue" sums `mrr_usd` over 3,436 rows of `ariel_product_metrics` and 9 have none
- **THEN** its note reads "9 of 3,436 rows have no MRR, $", with no table name, no "mrr usd" and not the title

#### Scenario: A table column with a label

- **WHEN** a `DataTable` column `{ field: "total", label: "Amount, $" }` shows `sum` of `amount` as `total` and 1,100 of 1,500 rows have no amount
- **THEN** its note reads "1,100 of 1,500 rows have no Amount, $"

#### Scenario: No stored label

- **WHEN** a `BarChart` sums `amount` over 1,500 leads and 1,100 have none
- **THEN** its note reads "1,100 of 1,500 rows have no Amount"

#### Scenario: A line chart with no stored label

- **WHEN** a `LineChart` sums `mrr_usd` over 3,436 rows and 9 have none
- **THEN** its note reads "9 of 3,436 rows have no MRR, $" (`humanColumn`, see `readable-names`), with no underscores

#### Scenario: A weekly chart with a partial last week

- **WHEN** the result has `partialBuckets` `{ first: false, last: true, until: "2026-03-25" }` for a week bucket
- **THEN** a note reads "Last week is partial · data until 25 Mar"

#### Scenario: A monthly chart with a partial first month

- **WHEN** the result has `partialBuckets` `{ first: true, last: false, from: "2026-01-14" }` for a month bucket
- **THEN** a note reads "First month is partial · data from 14 Jan"

#### Scenario: Both ends partial

- **WHEN** the result has `partialBuckets` `{ first: true, last: true, from: "2026-01-03", until: "2026-03-25" }` for a week bucket
- **THEN** a note reads "First and last weeks are partial · data 3 Jan – 25 Mar"

#### Scenario: Nothing to say

- **WHEN** `missing` is empty and `partialBuckets` is false or absent
- **THEN** no note is added
