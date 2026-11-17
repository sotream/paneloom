## ADDED Requirements

### Requirement: A hidden column is never read by a run

The run route SHALL introspect with the Settings list of hidden columns, so that the compiler sees which columns are hidden (`redacted`), and a widget whose query reads a hidden column (a measure, a dimension or a filter field, a Filter widget's column, a table's columns) SHALL be refused with `422` `query_rejected` and the message "The query was rejected (column_hidden)." before anything is executed. The refusal writes an audit entry of status `rejected` and returns no row. A date-range Filter on a hidden column keeps its row count only (it never reads the column), and a dashboard filter on a hidden column is skipped as `column_hidden`, both as before. A stored widget that was valid when it was saved and whose column was hidden later is refused the same way, and runs again when the column is shown.

#### Scenario: A column hidden after the save

- **GIVEN** a saved DataTable over `email`, and Settings that then hide `email`
- **WHEN** the widget is run
- **THEN** the answer is `422` `query_rejected` "The query was rejected (column_hidden)." and holds no row; after the setting is cleared the run answers `200`
