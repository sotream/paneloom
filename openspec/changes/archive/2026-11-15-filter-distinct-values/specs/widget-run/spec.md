## ADDED Requirements

### Requirement: A Filter's values are distinct

The run and the copy endpoints SHALL compile the query of a widget whose component is `Filter` with `distinct: true`, and the query of any other widget without it. The `sql` and `displaySql` of the run result, the audit row and Copy SQL SHALL be that compiled SQL. The stored query SHALL NOT change.

#### Scenario: A Stage filter on the seed

- **WHEN** a Filter on `stage` with limit 50 is run on a table of 200 rows whose first 60 are "new"
- **THEN** the result has one row per distinct stage, not 50 rows of "new"

#### Scenario: A table of records

- **WHEN** a DataTable with dimensions and no measure is run
- **THEN** its SQL has no `DISTINCT`

#### Scenario: Copy SQL

- **WHEN** Copy SQL is used on a Filter
- **THEN** it carries `SELECT DISTINCT`
