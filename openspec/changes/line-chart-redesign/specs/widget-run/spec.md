## MODIFIED Requirements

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
