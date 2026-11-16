## MODIFIED Requirements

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
