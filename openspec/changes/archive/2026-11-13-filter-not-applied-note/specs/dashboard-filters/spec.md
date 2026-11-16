## ADDED Requirements

### Requirement: A type mismatch names the column's type

A `skipped` entry with the reason `type_mismatch` SHALL carry `columnType`, one of `text`, `number`, `boolean` or `date` (a `timestamp` column is `date`), the type of the widget's table column in the introspected schema. No other reason SHALL carry it. It is the name of a type, never a value.

#### Scenario: A list on a date column

- **WHEN** a `select` filter on a column that is a `date` in this widget's table is skipped with `type_mismatch`
- **THEN** the entry is `{ filterId, reason: "type_mismatch", columnType: "date" }`

#### Scenario: Another reason

- **WHEN** a filter is skipped with `column_not_in_table`
- **THEN** the entry has no `columnType`
