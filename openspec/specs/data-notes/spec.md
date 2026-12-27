# data-notes Specification

## Purpose
TBD - created by archiving change empty-results-and-data-notes. Update Purpose after archive.

## Requirements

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

### Requirement: Notes for repeated ids and non-positive values, at most two with the missing-values note

A widget whose run result has `repeats` SHALL show, for each entry, "<Column as a name> repeats: <rows> rows, <distinct> distinct" (the column named as `humanField` does, digits grouped), and a widget whose result has `nonPositive` SHALL show "<count> <noun> have <field> of 0 or less" (an `avg`, with no article) or "<count> <noun> have a negative <field>" (a `sum`), the noun being the table name and the field written with spaces. Together with the missing-values note a widget SHALL show at most 2 of these data-quality notes. The order SHALL be non-positive, missing, repeats when `nonPositive` is for an `avg` field (`negativeOnly` false), and missing, repeats, non-positive otherwise; the partial-buckets note SHALL NOT count toward the two; a `KpiCard` SHALL show every note, the partial-buckets note and these at most two, in this order, in its one line ("A KPI's low-confidence badge and notes are one line" of `kpi-card`), not only the first. Nothing SHALL be shown when a fact is absent.

#### Scenario: The ticket count

- **WHEN** a KPI counts tickets and the result has `repeats` for `ticket_no` with 400 rows and 380 distinct
- **THEN** its note reads "Ticket no repeats: 400 rows, 380 distinct"

#### Scenario: The average resolution

- **WHEN** a KPI averages `resolution_minutes` and the result has `nonPositive` with count 23 and 16 missing values
- **THEN** its note reads "23 tickets have resolution minutes of 0 or less", not the missing-values note

#### Scenario: The order for an average

- **WHEN** a bar chart's result has a non-positive count for an `avg` field, a missing-values fact and a repeat
- **THEN** it shows the non-positive note and then the missing-values note

#### Scenario: The order for a sum or a count

- **WHEN** a bar chart's result has a missing-values fact for two fields, a repeat and a non-positive count for a `sum` field
- **THEN** it shows the two missing-values notes only; with one missing-values fact it shows that note and then the repeats note

#### Scenario: Clean data

- **WHEN** the result has none of the facts
- **THEN** no note is added

### Requirement: The note for several partial periods

When `lastCount` is N, 2 or more, the partial note of a `LineChart` SHALL read "Last N <bucket>s are partial · data until <date>". With a partial first bucket too it SHALL read "First <bucket> and last N <bucket>s are partial · data <from> – <until>". A date that is absent is left out with its words. One partial end reads as before.

#### Scenario: Two partial months

- **WHEN** `lastCount` is 2 for a month bucket and `until` is 2026-12-02, with data crossing a year
- **THEN** the note reads "Last 2 months are partial · data until 2 Dec 2026"
