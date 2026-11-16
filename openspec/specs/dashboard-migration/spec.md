# dashboard-migration Specification

## Purpose
TBD - created by archiving change change-bar-chart-and-data-table-contract. Update Purpose after archive.

## Requirements

### Requirement: Version 2 and migration from version 1

The dashboard version SHALL be 2, and `migrateDashboard` SHALL migrate a version 1 dashboard to version 2 without changing its input. A stored dashboard version SHALL be migrated when it is read and SHALL NOT be rewritten in storage; a save SHALL write version 2. A migrated dashboard SHALL pass validation, or the read SHALL fail with `migration_failed`.

#### Scenario: A stored version 1

- **WHEN** a stored version 1 dashboard is read
- **THEN** the answer is a valid version 2 dashboard and the stored row is unchanged

#### Scenario: A save

- **WHEN** a dashboard is saved after being read
- **THEN** the new stored version is version 2

### Requirement: Bar chart migration

A version 1 `BarChart` SHALL migrate as follows: with a bucketed dimension it becomes a `LineChart` with the same query and the props `title` and `yFormat` only; with several measures it keeps the first measure and drops the `orderBy` entries that named a dropped alias; `variant` and `showLegend` are dropped.

#### Scenario: A time bar chart

- **WHEN** a bar chart groups by `month` with a bucket
- **THEN** it becomes a line chart with the same query

#### Scenario: Several measures

- **WHEN** a bar chart has measures `a`, `b` and `orderBy` `b` descending
- **THEN** it keeps `a` and has no `orderBy` on `b`

### Requirement: Table migration

A version 1 `DataTable` SHALL migrate to column objects: the aliases of its `columns` (or, when absent, every measure then every dimension of the query), each with a type (`number` for a measure, `date` for a dimension with a bucket, otherwise `text`), a label (the alias with underscores as spaces and the first letter upper-cased, at most 24 characters), and a priority (1 for the first three columns, 2 for the next two, 3 for the rest); columns beyond the eighth are dropped; `sort` is the first `orderBy` entry whose alias is a kept column; `pageSize` is dropped. A migration SHALL NOT add a delta, a threshold or a polarity.

#### Scenario: Aliases to columns

- **WHEN** a table has `columns` `["country", "total_mrr"]` over a dimension and a measure
- **THEN** it has a `text` column "Country" and a `number` column "Total mrr", both priority 1

#### Scenario: Ten columns

- **WHEN** a table has ten columns
- **THEN** eight remain, priorities 1, 1, 1, 2, 2, 3, 3, 3
