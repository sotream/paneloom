## MODIFIED Requirements

### Requirement: SQL for reading

`sql` SHALL be the display form of the widget's SQL with every parameter filled in as a literal and nothing else: no header or comment line. Strings SHALL be single-quoted with quotes doubled, numbers and booleans written as they are, `null` as `NULL`, dates and timestamps as quoted ISO strings and lists as parenthesised lists. The technical schema qualifier of the source SHALL NOT appear.

#### Scenario: A string with a quote

- **WHEN** a filter value is `O'Neil`
- **THEN** the SQL has `'O''Neil'`

#### Scenario: A CSV source

- **WHEN** the table lives in the schema `csv_ab12cd34`
- **THEN** that qualifier is not in the text

#### Scenario: SQL only

- **WHEN** the copy route answers
- **THEN** the first line of `sql` is `SELECT` and the text has several lines

### Requirement: Text for another AI tool

`forAi` SHALL hold, in this order: the opening line, the request lines (generation request, then the instructions of AI edits of this widget), the widget's title, a "What it shows" block, its assumptions, the line `The SQL below is for reading, not for running as is.`, `sql`, the source's human name, and the schema of the source as tables and columns with logical types. The "What it shows" block SHALL be `What it shows:` followed by one line `- <Period|Filters|Aggregation|Grouping|Sort|Limit>: <text>` for each non-empty entry of `queryDetails`, built from the stored query without a model. Request lines SHALL be present only for the `editor` and `admin` roles. Columns that the settings redact SHALL be left out. It SHALL NOT contain any sample value or result row, whatever the `includeSamples` setting is.

#### Scenario: What it shows

- **WHEN** the widget counts leads by month with a period filter and a limit of 12
- **THEN** `forAi` has the lines `What it shows:`, `- Period: ...`, `- Aggregation: ...`, `- Grouping: ...` and `- Limit: ...` after the title

#### Scenario: Nothing to show

- **WHEN** an entry of `queryDetails` is `null` or empty
- **THEN** its line is left out

#### Scenario: A viewer

- **WHEN** a viewer asks for the copy
- **THEN** `forAi` has no request lines and is otherwise the same as an editor's

#### Scenario: A redacted column

- **WHEN** a column is in the redacted list
- **THEN** its name is not in the schema part

#### Scenario: Samples switched on

- **WHEN** `includeSamples` is on
- **THEN** `forAi` still holds no sample value
