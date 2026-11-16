# dashboard-filters Specification

## Purpose
TBD - created by archiving change server-side-dashboard-filters. Update Purpose after archive.

## Requirements

### Requirement: The run takes dashboard filters

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL accept an optional JSON body `{ filters: [{ filterId, value }] }` with at most 24 entries and no `filterId` twice, `filterId` naming a `Filter` widget of the stored dashboard and `value` by its control: a `select` one string of at most 200 characters or `null` (no value), a `multiselect` an array of 1 to 50 such strings, a `date_range` `{ from?, to? }` with ISO dates `YYYY-MM-DD` (at least one, `from` not after `to`). An empty value (an empty string, an empty array, a range with no bound) SHALL be ignored. A malformed body, an unknown `filterId` or an invalid value SHALL answer `400` `invalid_filters` with the issues, before a budget unit is taken or any query runs. The server SHALL read the column, the control and the targets from the stored Filter widget and SHALL NOT accept a column, table, operator or SQL from the client.

#### Scenario: A plan filter on a count

- **WHEN** a Filter widget `plan-filter` (control `select`, column `plan`) exists and the request is `{ filters: [{ filterId: "plan-filter", value: "Pro" }] }` for a KPI that counts rows of a table with a `plan` column
- **THEN** the KPI counts only the rows whose `plan` is `Pro`, though its result has no `plan` column

#### Scenario: An unknown filter

- **WHEN** a `filterId` is not a Filter widget of the dashboard
- **THEN** the answer is `400` `invalid_filters` with the issue at `/filters/0/filterId`, and no run or budget unit happens

#### Scenario: A bad value

- **WHEN** a `date_range` value has `from` after `to`, or a `multiselect` has 51 values
- **THEN** the answer is `400` `invalid_filters`

#### Scenario: No filters

- **WHEN** the body is absent, or every value is empty
- **THEN** the run is the widget's own query and the result has no `dashboardFilters`

### Requirement: Which widgets a filter applies to

A filter SHALL be skipped for a widget with the first reason that holds, in this order: `not_a_target` (the filter has `targets` and the widget is not one of them), `column_not_in_table` (the filter's column is not a column of the widget's table in the introspected schema, matched by name), `column_hidden` (the column is listed in Settings `redactColumns` or matches the default redaction pattern), `type_mismatch` (the value cannot be converted to the column's type: a `text` column takes a string, a `number` column a finite number, a `boolean` column `true` or `false`, a `date` or `timestamp` column only a `date_range`). Otherwise it SHALL be applied, whether or not the column is in the widget's result. A `Filter` widget's own run SHALL ignore `filters` and report none. A filter with an ignored value SHALL be neither applied nor skipped.

#### Scenario: A column hidden by Settings

- **WHEN** `plan` is in Settings `redactColumns`
- **THEN** the filter is skipped for every widget with `column_hidden` and no condition on `plan` is run

#### Scenario: Not a target

- **WHEN** the filter's `targets` are `["leads-by-stage"]` and a KPI is run
- **THEN** the filter is skipped for the KPI with `not_a_target`

#### Scenario: A table without the column

- **WHEN** a widget's table has no `plan` column
- **THEN** the filter is skipped with `column_not_in_table` and the widget runs as before

### Requirement: The condition

An applied filter SHALL be added to the widget's query spec as a bound filter before compiling: `eq` for a `select`, `is_null` for a `select` of `null`, `in` for a `multiselect`, and for a `date_range` `between` (both bounds), `gte` (only `from`) or `lte` (only `to`) with the date-only strings, so the date-only rule for a `timestamp` column applies. It SHALL be appended to the widget's own filters (AND), SHALL be a bound parameter, and SHALL NOT change the stored widget or any dashboard version. The query SHALL stay read-only.

#### Scenario: A date range on a timestamp column

- **WHEN** a `date_range` of 1 to 28 Feb 2025 is applied to a `timestamp` column
- **THEN** the rows of 28 February are included (the half-open range of the compiler)

#### Scenario: The stored widget is untouched

- **WHEN** a run applies a filter
- **THEN** the dashboard's current version and the widget's query are the same as before

### Requirement: The result says what was applied

When the request had at least one filter with a value, the run result SHALL carry `dashboardFilters` `{ applied: [{ filterId, field, text }], skipped: [{ filterId, reason }] }` with `reason` one of `not_a_target`, `column_not_in_table`, `column_hidden`, `type_mismatch`, and `text` a sentence for people built from the Filter's label and the value ("Plan is Pro", "Plan is one of Pro, Team", "Plan has no value", "Created is from 1 Jan 2026 to 26 Mar 2026"). `sql`, `displaySql` and `params` SHALL be those of the query that ran. The counts of missing values, the data-quality facts and the partial buckets SHALL be computed from the same effective query; `dataBounds` of an empty result SHALL stay the whole table's. The run SHALL take one budget unit and write one audit row, as today, with the executed `sql` and `params`.

#### Scenario: Applied and skipped

- **WHEN** two filters are sent, one applies to a KPI and the other's column is not in its table
- **THEN** `applied` has the first and `skipped` has the second with `column_not_in_table`

#### Scenario: The extras follow the filter

- **WHEN** a filter leaves 100 of 400 rows and the widget sums a field
- **THEN** `missing` counts the missing values among those 100 rows

#### Scenario: One audit row

- **WHEN** a filtered run finishes
- **THEN** one audit row is written with the executed SQL and the filter value among its parameters

### Requirement: No OR for no value

A `multiselect` filter SHALL NOT filter on "no value" together with values. The frontend SHALL NOT offer the no-value option for a `multiselect`; a `select` MAY filter on no value.

#### Scenario: A select on no value

- **WHEN** a `select` filter sends `null` for column `plan`
- **THEN** the condition is `plan IS NULL`

### Requirement: A type mismatch names the column's type

A `skipped` entry with the reason `type_mismatch` SHALL carry `columnType`, one of `text`, `number`, `boolean`, `date` or `other` (a `timestamp` column is `date`; `other` is a column the source gives no logical type), the type of the widget's table column in the introspected schema. No other reason SHALL carry it. It is the name of a type, never a value. The header tooltip for `other`, or for an entry without `columnType`, SHALL read "<label> does not fit this column".

#### Scenario: A list on a date column

- **WHEN** a `select` filter on a column that is a `date` in this widget's table is skipped with `type_mismatch`
- **THEN** the entry is `{ filterId, reason: "type_mismatch", columnType: "date" }`

#### Scenario: A column of no known type

- **WHEN** a filter on a column of type `other` is skipped with `type_mismatch`
- **THEN** the entry has `columnType: "other"` and the tooltip reads "<label> does not fit this column"

#### Scenario: Another reason

- **WHEN** a filter is skipped with `column_not_in_table`
- **THEN** the entry has no `columnType`

### Requirement: A date range replaces the widget's period

A filter whose `control` is `date_range` SHALL, for a widget it applies to, replace the widget's period instead of being added to its conditions. When the widget has a period (`periodOf` of its query), the `between` filter that is that period SHALL be removed and the range SHALL be applied on the widget's period column (`between [from, to]`, or `gte`/`lte` for a range with one end); the widget's other conditions SHALL stay. When the widget has no period and its table has the Filter's own column and that column is a date or timestamp, the range SHALL be added on that column. Otherwise the widget SHALL be skipped with the reason `column_not_in_table`. The reasons `not_a_target`, `column_hidden` and `type_mismatch` SHALL come first in the existing order. `dashboardFilters.applied` of a filter that replaced a period SHALL carry `period: { field, from, to }`, the range that ran (ISO days) and its column. The stored widget SHALL NOT change; the wire format of the request SHALL NOT change.

#### Scenario: A widget with a period

- **WHEN** a widget has `created_at between 2025-10-01 and 2025-12-31` and a date range 2026-03-02 to 2026-03-22 is applied
- **THEN** the query that runs has `created_at between 2026-03-02 and 2026-03-22` and no condition for the old period, its other conditions are unchanged, and `applied[0].period` is `{ field: "created_at", from: "2026-03-02", to: "2026-03-22" }`

#### Scenario: The widget's column, not the Filter's

- **WHEN** the Filter is on `closed_at` and the widget's period is on `created_at`
- **THEN** the range is applied on `created_at`

#### Scenario: A widget without a period

- **WHEN** a widget has no period and its table has the Filter's column `created_at`
- **THEN** the range is added on `created_at` and `applied[0]` has no `period`

#### Scenario: A widget without a date

- **WHEN** a widget has no period and no column of the Filter's name
- **THEN** it is skipped with `column_not_in_table` and its header says "Not filtered by <label>"

#### Scenario: An open-ended range

- **WHEN** a value has only `from`
- **THEN** the period is replaced by `gte from` on the widget's period column

#### Scenario: The stored dashboard

- **WHEN** a date range is applied and the dashboard is read
- **THEN** every widget still has its own period
