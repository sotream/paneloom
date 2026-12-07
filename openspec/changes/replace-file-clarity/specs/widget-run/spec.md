## ADDED Requirements

### Requirement: A rejected run names a missing or changed column

When a run of a widget is refused with `422` `query_rejected` because the data layer rejected the query (compile or database), the server SHALL check the widget against the columns of its source with `validateWidget` of `@paneloom/catalog` (for a CSV source, the stored `source.dataset.columns` of the table; for another source, the schema the compile used). If the first issue, in the order of the query (measures, dimensions, filters), has the code `unknown_column` or `type_mismatch`, the answer SHALL carry, besides `error`, `code` and `message`, the fields `problem` (`column_missing` or `column_type_changed`), `column` (the sanitised column name) and, for `column_type_changed`, `received` (the column's logical type now) and `allowed` (the logical types the widget accepts there, an array). The fields hold no cell and no value. `message` stays as it is today. No other answer changes, the run is still audited as `rejected`, and the check reads no data and opens no connection beyond the run's own. A rejection that is not about a column carries none of the fields.

#### Scenario: A missing column

- **GIVEN** a widget that groups by `delivery_days` and a source that no longer has it
- **WHEN** the widget is run
- **THEN** the answer is `422` `query_rejected` with `problem` `column_missing` and `column` `delivery_days`, and no `received` or `allowed`

#### Scenario: A column of another type

- **GIVEN** a widget that sums `amount`, now a `text` column
- **WHEN** the widget is run
- **THEN** the answer is `422` with `problem` `column_type_changed`, `column` `amount`, `received` `text` and `allowed` `["number"]`

#### Scenario: Another rejection

- **WHEN** the query is rejected for a reason that is not a column
- **THEN** the answer has none of `problem`, `column`, `received`, `allowed`

#### Scenario: No cell in the answer

- **WHEN** the answer of either case is read
- **THEN** it holds only the column name and the type names
