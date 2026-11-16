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
