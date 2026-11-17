## ADDED Requirements

### Requirement: Exports are recorded

Every export that reaches the source SHALL write exactly one audit entry of kind `export`, after the query ends, whatever its result: `status` `ok`, `rejected` (the compiler refused the query, or the source's budget was spent), `timeout` or `unreachable`, with the widget's and dashboard's ids, the source id, the actor, `sql` and `params` as a run entry holds them, and `text` "Exported as <format>: <rows> rows, <columns> columns" (`<format>` is `csv` or `xlsx`; ", cut at the row limit" is appended when the result was cut). The entry SHALL NOT hold a row, a cell, a header, the widget's title, a file name or a sample value. A call refused before the query is attempted (`400`, `404`, `422` `not_exportable`, and `429` from the export window or the run slots) writes no entry. If writing fails, the answer SHALL NOT change and the failure is logged without content. `GET /api/v1/runs?kind=export` SHALL be valid, and the answer for an unknown kind SHALL read "Must be generate, edit, run, delete, chat, replace or export."

The `audit.kind` check SHALL allow `export` through a migration (the next free number; `0014_audit_export.sql` when this was written) that rebuilds `audit_kind_check`, and the migration SHALL come with a new upgrade fixture generation made by the code before it, as `upgrade-test` requires.

#### Scenario: An export is recorded

- **WHEN** a viewer exports "Top accounts" (3 rows, 4 columns) as `xlsx`
- **THEN** `GET /runs?kind=export` lists one entry with `status` `ok`, the widget and dashboard ids, the actor, `sql` and `params` equal to the run's, and `text` "Exported as xlsx: 3 rows, 4 columns"

#### Scenario: A cut result

- **GIVEN** `QUERY_MAX_ROWS=2` and a widget with 5 matching rows
- **WHEN** it is exported
- **THEN** the entry's `text` is "Exported as csv: 2 rows, 3 columns, cut at the row limit"

#### Scenario: Refused queries and limits

- **WHEN** a widget over a hidden column is exported, and a source over its budget is exported
- **THEN** each writes one entry with `status` `rejected`; and a call with `format=pdf` or for a Filter widget writes none

#### Scenario: Nothing sensitive

- **GIVEN** a row value `CANARY-ROW` and a title `CANARY-TITLE`
- **WHEN** the widget is exported and the log is read
- **THEN** the entry's serialisation contains neither canary

#### Scenario: The migration

- **WHEN** `paneloom migrate` runs on the fixture of the store before the migration
- **THEN** the old migrations keep their checksums, the new one is applied, and an `export` entry can be written
