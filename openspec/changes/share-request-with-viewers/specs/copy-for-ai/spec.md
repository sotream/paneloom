## MODIFIED Requirements

### Requirement: Text for another AI tool

`forAi` SHALL hold, in this order: the opening line, the request lines (the generation request, then the instructions of AI edits of this widget), the widget's title, a "What it shows" block, its assumptions, the line `The SQL below is for reading, not for running as is.`, `sql`, the source's human name, and the schema of the source as tables and columns with logical types. The request lines SHALL be present for every role, `viewer` included, and SHALL be absent for every role when the dashboard has no stored request. The "What it shows" block SHALL be `What it shows:` followed by one line `- <Period|Filters|Aggregation|Grouping|Sort|Limit>: <text>` for each non-empty entry of `queryDetails`, built from the stored query without a model. Columns that the settings redact SHALL be left out. It SHALL NOT contain any sample value or result row, whatever the `includeSamples` setting is.

#### Scenario: A viewer gets the request

- **WHEN** a viewer asks for the copy of a widget of a dashboard that was generated from a request
- **THEN** `forAi` has the line `Request: <the request>` and is otherwise the same as an editor's

#### Scenario: Edit instructions for every role

- **WHEN** the widget was changed twice with AI instructions
- **THEN** `forAi` of a viewer, an editor and an admin has the two `Edit instruction:` lines after the request, oldest first

#### Scenario: No stored request

- **WHEN** the dashboard has no stored request (written by hand, or made before requests were kept)
- **THEN** `forAi` has no request line and no empty section, for every role

#### Scenario: A redacted column

- **WHEN** a column is in the redacted list
- **THEN** its name is not in the schema part

#### Scenario: Samples switched on

- **WHEN** `includeSamples` is on
- **THEN** `forAi` still holds no sample value
