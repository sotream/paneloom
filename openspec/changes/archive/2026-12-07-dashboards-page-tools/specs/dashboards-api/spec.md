## ADDED Requirements

### Requirement: A list row carries its widgets' titles

Each item of `layout` in a row of `GET /api/v1/dashboards` SHALL carry `title`, the widget's own name: its `title` prop when it is a non-empty string, else, for a `Filter`, its `label`, and the key SHALL be absent when the widget has neither (the type name and the id are never a title). The rows SHALL still be only the dashboards the caller may view, in the same order, and `limit`, `offset` and `next` SHALL be unchanged. The titles are read from the stored version the row already reads; no new column, index or query parameter is added, and nothing is written.

#### Scenario: Titles in the list

- **GIVEN** a dashboard with a `KpiCard` titled "Revenue", a `LineChart` titled "Revenue by month" and a `Filter` labelled "Region"
- **WHEN** `GET /api/v1/dashboards` is sent
- **THEN** its row's `layout` items carry `title` "Revenue", "Revenue by month" and "Region", with `type` `KpiCard`, `LineChart` and `Filter`

#### Scenario: A widget with no title

- **WHEN** a `DataTable` has no `title`
- **THEN** its `layout` item has `type` `DataTable` and no `title` key

#### Scenario: Visibility is unchanged

- **WHEN** a caller who cannot view a dashboard lists dashboards
- **THEN** that dashboard's row, and so its widgets' titles, is not in the answer
