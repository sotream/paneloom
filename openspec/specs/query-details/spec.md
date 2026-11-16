# query-details Specification

## Purpose
TBD - created by archiving change add-query-details-and-copy-for-ai. Update Purpose after archive.

## Requirements

### Requirement: Query details

`describeQuery` SHALL turn a widget's query into a list of plain lines without calling a model or a database: the aggregation of each measure ("sum of mrr as total"), the grouping of each dimension with its bucket ("by month"), each filter ("country is Germany", "month between 2026-01-01 and 2026-11-30"), the period when a date or bucket field is filtered, the sort ("highest total first"), and the limit ("first 10 rows"). It SHALL NOT invent a meaning for a field and SHALL NOT change its input.

#### Scenario: A grouped sum

- **WHEN** the query has the measure `sum` of `mrr`, the dimension `country` and `orderBy` the measure `desc`
- **THEN** the lines say the sum of mrr, grouped by country, highest first

#### Scenario: A period

- **WHEN** a filter is `between` on a date field
- **THEN** the details give the period from both bounds

#### Scenario: No filters

- **WHEN** the query has no filters
- **THEN** the details say nothing is filtered

#### Scenario: Every operator

- **WHEN** a query uses any filter operator the catalog allows
- **THEN** the line for that filter reads in plain words and never shows a raw operator token

### Requirement: Keyed query details

`queryDetails(query)` SHALL return `{ period, filters, aggregation, grouping, sort, limit }`: `period` the period line or `null`, `filters` the other condition lines (empty when none), `aggregation` the measure lines joined by `"; "`, `grouping`, `sort` and `limit` a line or `null`. `describeQuery` SHALL be built from it and SHALL keep its exact output. It SHALL NOT call a model or a database and SHALL NOT change its input.

#### Scenario: Same lines

- **WHEN** `describeQuery` runs on the existing fixtures
- **THEN** every existing expectation passes unchanged, and `queryDetails` returns the same lines split by key

#### Scenario: Nothing filtered

- **WHEN** the query has no filters
- **THEN** `filters` is `[]` and `period` is `null`

### Requirement: The Dashboard filter row

Query details SHALL keep showing the widget's own filters only. When the widget's last run result has `dashboardFilters.applied`, it SHALL show one more row "Dashboard filter" with the `text` of each applied filter, and SHALL NOT list skipped filters. The SQL shown SHALL be the SQL of that run.

#### Scenario: A filtered KPI

- **WHEN** a KPI was run with the plan filter "Pro" applied
- **THEN** Query details shows its own filters, a row "Dashboard filter: Plan is Pro", and the SQL with the condition

#### Scenario: No dashboard filter

- **WHEN** nothing was applied
- **THEN** there is no "Dashboard filter" row
