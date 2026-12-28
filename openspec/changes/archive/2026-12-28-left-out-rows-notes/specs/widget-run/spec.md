## ADDED Requirements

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
