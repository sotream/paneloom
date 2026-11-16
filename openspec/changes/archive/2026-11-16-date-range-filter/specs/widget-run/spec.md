## ADDED Requirements

### Requirement: A date Filter's run returns the data's bounds

The run of a widget whose component is `Filter` and whose `control` is `date_range` SHALL execute one aggregate, `min` and `max` of its dimension's column under its own conditions, and SHALL return no rows (`columns: []`, `rows: []`, `rowCount: 0`, `truncated: false`) and `dataBounds { column, min, max }` (ISO days, `null` for a table with no value). The `sql`, `displaySql`, `params` and the audit row SHALL be that aggregate. A hidden column SHALL give no bounds. A `select` or `multiselect` Filter SHALL be run as before.

#### Scenario: The bounds

- **WHEN** a date Filter on `created_at` runs and the data spans 3 Jan to 25 Mar 2026
- **THEN** the result has no rows and `dataBounds` is `{ column: "created_at", min: "2026-01-03", max: "2026-03-25" }`

#### Scenario: An empty table

- **WHEN** the table has no rows
- **THEN** `min` and `max` are `null`

#### Scenario: A hidden column

- **WHEN** the Filter's column is hidden
- **THEN** the result has no `dataBounds` and the aggregate does not read the column

### Requirement: A KpiCard under a date range carries its comparison

When a date filter with both ends has replaced the period of a `KpiCard` (or been added on its column), the run result SHALL carry `comparison: { previous: { from, to, value }, total? }`. `previous.from` and `previous.to` SHALL be the days `[from - len, from - 1]` where `len` is the number of days of the range, inclusive, and `previous.value` the card's measure over them under the card's other conditions. `total` SHALL be present only when the card has a time bucket, and SHALL be the measure over `[from, to]` with no bucket. Each SHALL be one single-row aggregate in the same source call, within the run's remaining time; a failure, no time left, a hidden measure column or no rows SHALL leave that value `null` or the fact out and SHALL NOT fail the run. A range with one end, a card the filter was skipped for, and a run with no date filter SHALL have no `comparison`. The main query, its SQL and the audit row of the run SHALL NOT change.

#### Scenario: Last 7 days on a monthly card

- **WHEN** a card with a monthly bucket runs with the range 20 to 26 Mar 2026
- **THEN** `comparison.previous` is 13 to 19 Mar 2026 and `comparison.total` the measure over 20 to 26 Mar

#### Scenario: A card with no bucket

- **WHEN** a card with no time dimension runs with the range 1 to 31 Mar 2026
- **THEN** its one row is the value, `comparison.previous` covers 29 Jan to 28 Feb 2026 (31 days) and there is no `total`

#### Scenario: A measure that is not additive

- **WHEN** the card's measure is `avg` or `count_distinct`
- **THEN** `total` is a query over the range, not a sum or mean of the buckets

#### Scenario: Nothing to compare with

- **WHEN** the previous period query fails, runs out of time or finds no rows
- **THEN** the run succeeds and `previous.value` is `null`

#### Scenario: Without a range

- **WHEN** no date filter is active
- **THEN** there is no `comparison` and the card behaves as before
