# widget-run Specification

## Purpose
TBD - created by archiving change empty-results-and-data-notes. Update Purpose after archive.

## Requirements

### Requirement: The run result can carry three data facts

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL return, besides today's fields, these optional fields. **`dataBounds`** `{ column, min, max }` (ISO dates or `null`) when `rowCount` is 0 and the query has a period on a `date` or `timestamp` column: the minimum and maximum of that column over the whole table, with no filter. **`partialBuckets`** `{ first, last, from?, until? }` for a `LineChart` with a time-bucketed dimension and at least one row and no truncation: for a `week`, `month`, `quarter` or `year` bucket, `first` is true when the minimum date of the widget's filtered rows is after the first bucket's first day and `last` is true when the maximum date is before the last bucket's last day (UTC, day granularity), and `from` and `until` are that minimum and maximum date as ISO days (UTC), present when `first` or `last` is true; for an `hour` or `day` bucket both are false and there are no dates. **`missing`** `[{ field, missing, total }]` for the distinct fields of `sum` and `avg` measures, only entries with `missing` above 0, where `total` is the count of the widget's filtered rows and `missing` is `total` minus the count of that field. They SHALL come from at most one extra aggregate query per run, executed inside the run's source call with its timeout, row limit and abort signal, taking no extra budget unit and writing no extra audit row. A failed, timed-out or rejected extra query SHALL leave the fields out and SHALL NOT fail the run. `sql`, `displaySql` and `params` SHALL stay those of the widget's own query.

#### Scenario: Empty with a period

- **WHEN** a widget with the period 1 to 28 Feb 2025 returns no rows
- **THEN** the result has `dataBounds` with the table's first and last date of that column, and the audit log has one run row

#### Scenario: Partial edges

- **WHEN** a monthly line chart's filtered data begins on 14 January and ends on 31 March
- **THEN** `partialBuckets` is `{ first: true, last: false, from: "2026-01-14", until: "2026-03-31" }`

#### Scenario: Day buckets

- **WHEN** the bucket is `day`
- **THEN** `partialBuckets` is `{ first: false, last: false }` with no dates

#### Scenario: Missing values

- **WHEN** a KPI sums `amount`, 150 rows match and 40 have an amount
- **THEN** `missing` is `[{ field: "amount", missing: 110, total: 150 }]`, and it is absent when every row has one

#### Scenario: The extra query fails

- **WHEN** the extra query times out
- **THEN** the run still returns its rows with none of the three fields

### Requirement: The run result carries the source's currency

The result of `POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL include `currency`, the source's code or `null`.

#### Scenario: A source with a currency

- **WHEN** a widget of a source with currency `UAH` is run
- **THEN** the result has `currency` "UAH"

#### Scenario: A source without one

- **WHEN** the source has none
- **THEN** `currency` is `null`

### Requirement: The run result can carry two data-quality facts

A non-empty run result MAY carry `repeats` `[{ column, rows, distinct }]` and `nonPositive` `{ field, count, negativeOnly }`, as `data-quality-notes` defines them. The `nonPositive` query SHALL run for an `avg` target whatever notes are known, and for a `sum` target only when fewer than two data-quality notes are known. Apart from the checks of `unusual-rows`, a run SHALL send at most two extra aggregates, bounded as "The limits of the data-fact queries" says.

#### Scenario: An average with two notes known

- **WHEN** a widget averages `resolution_minutes`, and the first extra query already shows missing values and repeats
- **THEN** the non-positive query still runs and `nonPositive` is present when the count is above 0

#### Scenario: A sum with two notes known

- **WHEN** a widget sums a field and the first extra query already shows two data-quality notes
- **THEN** the non-positive query is not run

#### Scenario: Not enough time left

- **WHEN** the main query used almost all of the run's timeout
- **THEN** the extra queries are skipped and the run returns at once without the facts

### Requirement: A Filter's values are distinct

The run and the copy endpoints SHALL compile the query of a widget whose component is `Filter` with `distinct: true`, and the query of any other widget without it. The `sql` and `displaySql` of the run result, the audit row and Copy SQL SHALL be that compiled SQL. The stored query SHALL NOT change.

#### Scenario: A Stage filter on the seed

- **WHEN** a Filter on `stage` with limit 50 is run on a table of 200 rows whose first 60 are "new"
- **THEN** the result has one row per distinct stage, not 50 rows of "new"

#### Scenario: A table of records

- **WHEN** a DataTable with dimensions and no measure is run
- **THEN** its SQL has no `DISTINCT`

#### Scenario: Copy SQL

- **WHEN** Copy SQL is used on a Filter
- **THEN** it carries `SELECT DISTINCT`

### Requirement: A Filter's run is ordered A to Z and asks for one value more than its limit

The run and copy endpoints SHALL compile the query of a `Filter` with `ORDER BY <its dimension alias> ASC` (whatever `orderBy` is stored; the stored query SHALL NOT change) and with `LIMIT limit + 1`, and SHALL return at most `limit` rows. When the database returned more than `limit` rows, or the server's own row cap was reached, the result SHALL carry `truncated: true`; otherwise it SHALL NOT. The `sql`, `displaySql`, `params` and the audit row SHALL be what ran, with the extra row in the limit parameter. A widget that is not a Filter SHALL be compiled as before.

#### Scenario: A cut list

- **WHEN** a Filter with limit 50 on a column of 312 distinct values runs
- **THEN** the result has 50 rows, the first 50 values in ascending order, and `truncated` is true

#### Scenario: Exactly the limit

- **WHEN** a Filter with limit 50 on a column of exactly 50 distinct values runs
- **THEN** the result has 50 rows and `truncated` is false

#### Scenario: The model's order is not used

- **WHEN** a stored Filter has `orderBy` by its dimension descending
- **THEN** the SQL that ran has `ORDER BY ... ASC` and the stored query still says descending

#### Scenario: The maximum limit

- **WHEN** a Filter has limit 10000
- **THEN** the database is asked for 10001 rows, at most 10000 are returned and `truncated` follows the extra row or the server's cap

#### Scenario: The SQL is true

- **WHEN** Copy SQL is used on a Filter with limit 50
- **THEN** it carries `SELECT DISTINCT`, `ORDER BY ... ASC` and the limit parameter 51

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

### Requirement: A hidden column is never read by a run

The run route SHALL introspect with the Settings list of hidden columns, so that the compiler sees which columns are hidden (`redacted`), and a widget whose query reads a hidden column (a measure, a dimension or a filter field, a Filter widget's column, a table's columns) SHALL be refused with `422` `query_rejected` and the message "The query was rejected (column_hidden)." before anything is executed. The refusal writes an audit entry of status `rejected` and returns no row. A date-range Filter on a hidden column keeps its row count only (it never reads the column), and a dashboard filter on a hidden column is skipped as `column_hidden`, both as before. A stored widget that was valid when it was saved and whose column was hidden later is refused the same way, and runs again when the column is shown.

#### Scenario: A column hidden after the save

- **GIVEN** a saved DataTable over `email`, and Settings that then hide `email`
- **WHEN** the widget is run
- **THEN** the answer is `422` `query_rejected` "The query was rejected (column_hidden)." and holds no row; after the setting is cleared the run answers `200`

### Requirement: The run path serves jobs

The function that runs a widget's query for a caller (`executeWidget`) SHALL accept a caller that is not an HTTP request: its first two parameters SHALL be replaced by one value carrying the trace id, the actor and a way to register an abort callback; the run and export routes build it from the request (a closed connection aborts the work, as today) and the scheduler builds it from the job's service actor and its shutdown signal. Its option `kind` SHALL accept `alert` and `report` besides `run` and `export`. This change SHALL NOT alter the run slots, the source budget, the run deadline, introspection with hidden columns, the cost guard, the row cap, the audit entry or the error mapping, so every check that applies to a person's run applies to a job's. This is the only edit of the function; it SHALL ship first, alone, with the existing tests of the run and export routes passing unchanged.

#### Scenario: No change for people

- **WHEN** the existing run and export tests run after the refactor
- **THEN** they pass unchanged, and a closed connection still aborts the source query

#### Scenario: A job takes every check

- **GIVEN** a job whose widget reads a hidden column, a job whose query is over the cost threshold, and a job on a source whose budget is spent
- **WHEN** they fire
- **THEN** they end with `column_hidden`, `query_too_expensive` and `budget_exceeded`, each with its audit entry of kind `alert` or `report`, exactly as a person's run would end

### Requirement: The number a card shows is one function

`@paneloom/catalog` SHALL export `readingNumber(widget, result, options?)` (the number a `KpiCard` shows, and the number of a named measure of a `LineChart` at its last or previous bucket, with the rows in time order; `null` for no data; the failure reasons `not_numeric`, `truncated`, `measure_gone`) and `formatReading(value, format, options)` (the rules of the frontend's `formatValue`). A test SHALL run the frontend's `kpiValue` and `formatValue` cases through them and compare the strings.

#### Scenario: Same number as the card

- **GIVEN** a card with a time bucket whose rows are given out of order
- **WHEN** `readingNumber` and the frontend's `kpiValue` read them
- **THEN** both give the measure of the last row in time order

### Requirement: A rejected run names a missing or changed column

When a run of a widget is refused with `422` `query_rejected` because the data layer rejected the query (compile or database), the server SHALL check the widget against the columns of its source with `validateWidget` of `@paneloom/catalog` (for a CSV source, the stored `source.dataset.columns` of the table; for another source, the schema the compile used). If the first issue, in the order of the query (measures, dimensions, filters), has the code `unknown_column` or `type_mismatch`, the answer SHALL carry, besides `error`, `code` and `message`, the fields `problem` (`column_missing` or `column_type_changed`), `column` (the sanitised column name) and, for `column_type_changed`, `received` (the column's logical type now) and `allowed` (the logical types the widget accepts there, an array). The fields hold no cell and no value. `message` stays as it is today. No other answer changes, the run is still audited as `rejected`, and the check reads no data and opens no connection beyond the run's own. A rejection that is not about a column carries none of the fields.

#### Scenario: A missing column

- **GIVEN** a widget that groups by `delivery_days` and a source that no longer has it
- **WHEN** the widget is run
- **THEN** the answer is `422` `query_rejected` with `problem` `column_missing` and `column` `delivery_days`, and no `received` or `allowed`

#### Scenario: A column of another type

- **GIVEN** a widget that sums `amount`, now a `text` column
- **WHEN** the widget is run
- **THEN** the answer is `422` with `problem` `column_type_changed`, `column` `amount`, `received` `text` and `allowed` `["number"]`

#### Scenario: Another rejection

- **WHEN** the query is rejected for a reason that is not a column
- **THEN** the answer has none of `problem`, `column`, `received`, `allowed`

#### Scenario: No cell in the answer

- **WHEN** the answer of either case is read
- **THEN** it holds only the column name and the type names

### Requirement: A KpiCard run reports a partial last bucket

The run extras SHALL report `partialBuckets` for a KpiCard with a week, month, quarter or year bucket, from the data's own bounds, as for a LineChart, with no new query.

#### Scenario: Partial month

- **WHEN** a KPI by month runs on data until 16 Nov
- **THEN** `partialBuckets.last` is true with `until` 2026-11-16

#### Scenario: Day bucket

- **WHEN** the bucket is day or hour
- **THEN** nothing is partial

### Requirement: A bucket that today has not left is partial

For `week`, `month`, `quarter` and `year` buckets, `partialBuckets.last` SHALL be true, whatever 'The run result can carry three data facts' says of the maximum date, when the last bucket holds today (UTC) or is after it, or ends after `until`. `until` SHALL be the latest date of the filtered rows that is not after today, absent when there is none. It applies to `LineChart` and `KpiCard`.

#### Scenario: Rows dated in the future

- **GIVEN** today is 27 Dec 2026, monthly data up to 2 Dec 2026 and three rows of 5 to 7 Jan 2027
- **WHEN** the chart runs
- **THEN** `partialBuckets` has `last: true`, `lastCount: 2` and `until: "2026-12-02"`

#### Scenario: The current month with no future rows

- **WHEN** today is 31 Dec 2026 and the data runs until 31 Dec 2026
- **THEN** December is partial

#### Scenario: A finished month

- **WHEN** today is 2 Jan 2027 and the data runs until 31 Dec 2026
- **THEN** December is not partial

### Requirement: The run result counts the trailing partial buckets

`partialBuckets` SHALL carry `lastCount`, the number of trailing result buckets that are partial, only when it is 2 or more; `last: true` without it means one. A trailing bucket is partial by the rule of 'A bucket that today has not left is partial'.

#### Scenario: One partial bucket

- **WHEN** only the last bucket is partial
- **THEN** `lastCount` is absent

### Requirement: Finding the latest date that is not after today

Only when the maximum date of the filtered rows is after today, the run extras SHALL send one more single-row aggregate, the maximum of the bucket's column with the added filter "not after today", beyond the limit of extra queries in 'The run result can carry two data-quality facts'. It follows the same time, budget, audit and failure rules as the other extra queries. When it fails, `until` is absent and the calendar rule still applies.

#### Scenario: No future date

- **WHEN** no date of the filtered rows is after today
- **THEN** no additional query is sent

### Requirement: What a cleaning filter is

A cleaning filter is a query filter `gte 0` or `gt 0` on a column that a `sum`, `avg` or `sum_last` measure of the same query reads. The `missing` and `repeats` facts SHALL be counted under the widget's other filters only. Every other filter still applies. `nonPositive` stays counted under all filters. The widget's own query, rows, SQL and audit row SHALL NOT change.

#### Scenario: A cleaning filter hid the empty rows

- **GIVEN** an average of `first_response_minutes` with that column `gte 0`, over 8,978 rows of which 186 are empty and none negative
- **THEN** `missing` says 186 of 8,978

#### Scenario: A filter the person asked for

- **WHEN** the query also filters `channel` to "email"
- **THEN** the counts are of email rows only

### Requirement: The run result says how many rows a cleaning filter left out

For each of the first two cleaning filters the run result SHALL carry in `leftOut` `{ field, count, zeroToo }`: the rows that pass the other filters and are below 0 (`gte`), or 0 or less (`gt`, `zeroToo` true); only when `count` is above 0. Each takes one single-row aggregate under the rules of the other extra queries, beyond their limit of two; a failure leaves that entry out.

#### Scenario: Returns left out

- **WHEN** a sum of `amount` filters `amount gte 0` and 54 rows are negative
- **THEN** `leftOut` is `[{ field: "amount", count: 54, zeroToo: false }]`

#### Scenario: Nothing removed

- **WHEN** no row is below 0
- **THEN** `leftOut` is absent

### Requirement: Gaps of a sum_last measure on the days it uses

For `sum_last`, `missing` SHALL count only rows on the days the shown values use: in each group and time bucket, the last day with data. An entry carries `days` (those with a gap), `missing` and `total` (the rows of those days). A `KpiCard` with a time bucket counts only the bucket whose value it shows. One extra query; a truncated answer or a failure leaves the fact out.

#### Scenario: A gap on the last day

- **WHEN** 2 rows of 31 Oct have no `mrr_usd` and October's value uses 31 Oct
- **THEN** `missing` has `missing: 2` and `days: ["2026-10-31"]`

#### Scenario: A gap on another day

- **WHEN** the only empty values are on 12 Oct
- **THEN** `missing` is absent

### Requirement: The limits of the data-fact queries

The extra queries of the data-quality facts SHALL run after the main query, inside the run's source call, with its row limit and abort signal and only the time left of the run's timeout. They take no budget unit and write no audit row. A failed or skipped one leaves its facts out without failing the run, `sql`, `displaySql` and `params` stay unchanged, and no model and no Copy for AI text uses the facts.

#### Scenario: A rejected extra query

- **WHEN** the source rejects an extra query
- **THEN** the run succeeds without that fact

### Requirement: The run result counts what unasked filters left out

For a widget with `unasked` filters the run result SHALL carry `notCounted` `{ rows, total, from?, until? }`, only when `rows` is above 0. `total` is the rows that pass every other filter, the dashboard's filters and row rules included; `rows` is how many of them the unasked filters drop together. A cleaning filter is not among them (see `leftOut`). A marked filter that a dashboard filter replaced is not counted as unasked.

#### Scenario: One basis picked

- **GIVEN** 3,044 rows, 948 of them with VAT
- **WHEN** a sum with the unasked filter `vat_included` `eq` false is run
- **THEN** `notCounted` has `rows` 948 and `total` 3044

#### Scenario: With a filter the person asked for

- **WHEN** the same widget also has the asked filter `region` `eq` "North"
- **THEN** both numbers are of rows in North only

#### Scenario: Nothing left out

- **WHEN** every row passes the unasked filter
- **THEN** `notCounted` is absent

### Requirement: The dates of the rows that stay

`notCounted` SHALL carry `from` when the first day of the rows that stay is later than that of `total`, and `until` when their last day is earlier. The column is the widget's first date or timestamp column as in `unusual-rows` (for a KPI also one that another widget on the table reads), else the only such column of the table, else none. A hidden column is never read.

#### Scenario: The last months are gone

- **GIVEN** rows from 1 January to 31 December and VAT from 1 September
- **WHEN** only rows without VAT stay
- **THEN** `until` is 31 August and `from` is absent

#### Scenario: The same dates

- **WHEN** the rows that stay have the first and the last day of all
- **THEN** there is neither key

### Requirement: The cost of counting unasked filters

`notCounted` SHALL take at most two single-row aggregate queries, through the read-only adapter and under "The limits of the data-fact queries", beyond the limit of two extra aggregates. A widget with no `unasked` filter SHALL take none. A failed or skipped one leaves the fact out.

#### Scenario: No time left

- **WHEN** the main query used the run's timeout
- **THEN** the run succeeds without `notCounted`
