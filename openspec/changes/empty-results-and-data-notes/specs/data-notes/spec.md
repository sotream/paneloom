## ADDED Requirements

### Requirement: Notes for partial buckets and missing values

A `LineChart` whose run result has `partialBuckets` with `first` or `last` true SHALL show a `DataNote` with no action: "The first and last <bucket>s may be partial" (or "The first <bucket> may be partial", "The last <bucket> may be partial"); the chart SHALL have no marker for it. A widget whose run result has `missing` entries SHALL show, for each of the first two, "<missing> of <total> <noun> have no <field>" with grouped digits, the noun being the table name with underscores as spaces and the field with underscores as spaces: as the `note` of a `KpiCard` and as a `DataNote` under a `LineChart`, `BarChart` or `DataTable`, stacked with the widget's other notes. Nothing SHALL be shown when `missing` is empty or absent.

#### Scenario: A KPI with missing values

- **WHEN** a KPI sums `amount` over 1,500 leads and 1,100 have none
- **THEN** its note reads "1,100 of 1,500 leads have no amount"

#### Scenario: A monthly chart with a partial first month

- **WHEN** the result has `partialBuckets` `{ first: true, last: false }` for a month bucket
- **THEN** a note reads "The first month may be partial" and the chart has no marker

#### Scenario: Nothing to say

- **WHEN** `missing` is empty and `partialBuckets` is false or absent
- **THEN** no note is added
