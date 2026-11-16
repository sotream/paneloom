## ADDED Requirements

### Requirement: The request is kept with the version

A generation SHALL store its request text, and an AI edit its instruction and the id of the widget it targeted, with the dashboard version it made. A manual save and a revert SHALL store neither. An earlier version SHALL have none.

#### Scenario: A generation

- **WHEN** a dashboard is generated from a request
- **THEN** its first version holds that request and no widget id

#### Scenario: An AI edit

- **WHEN** a widget is edited with an instruction
- **THEN** the new version holds the instruction and the widget's id

### Requirement: Copy endpoint

`POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` SHALL return `forAi` and `sql` as text for the widget in the dashboard's current version. It SHALL compile the stored query, SHALL NOT execute anything on the source and SHALL NOT read any row. It SHALL need the `viewer` role, answer `404` for an unknown dashboard or widget, and not change anything.

#### Scenario: A copy

- **WHEN** a viewer asks for a widget's copy
- **THEN** the answer has `forAi` and `sql`, and the source received no query

#### Scenario: An unknown widget

- **WHEN** the widget id is not in the dashboard
- **THEN** the answer is `404 widget_not_found`

### Requirement: SQL for reading

`sql` SHALL be the widget's SQL with every parameter filled in as a literal, headed by the line `-- for reading; not meant to be run`: strings single-quoted with quotes doubled, numbers and booleans as written, `null` as `NULL`, dates and timestamps as quoted ISO strings and lists as parenthesised lists. The technical schema qualifier of the source SHALL NOT appear.

#### Scenario: A string with a quote

- **WHEN** a filter value is `O'Neil`
- **THEN** the SQL has `'O''Neil'`

#### Scenario: A CSV source

- **WHEN** the table lives in the schema `csv_ab12cd34`
- **THEN** that qualifier is not in the text

### Requirement: Text for another AI tool

`forAi` SHALL hold, in this order: the request lines (generation request, then the instructions of AI edits of this widget), the widget's title, its assumptions, `sql`, the source's human name, and the schema of the source as tables and columns with logical types. Request lines SHALL be present only for the `editor` and `admin` roles. Columns that the settings redact SHALL be left out. It SHALL NOT contain any sample value or result row, whatever the `includeSamples` setting is.

#### Scenario: A viewer

- **WHEN** a viewer asks for the copy
- **THEN** `forAi` has no request lines and is otherwise the same as an editor's

#### Scenario: A redacted column

- **WHEN** a column is in the redacted list
- **THEN** its name is not in the schema part

#### Scenario: Samples switched on

- **WHEN** `includeSamples` is on
- **THEN** `forAi` still holds no sample value
