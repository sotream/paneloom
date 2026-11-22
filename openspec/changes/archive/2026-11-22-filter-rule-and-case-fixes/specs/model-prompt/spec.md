## MODIFIED Requirements

### Requirement: The prompt says when not to build a Filter

The schema text SHALL give ` ~<n> distinct` after a column whose `distinct` is known and above 20, and the instructions SHALL say: a `select` or `multiselect` Filter only on a column with at most 50 distinct values; for a column with more, build no Filter and say in an assumption of the widget it would control that the column has more than 50 values and that one value can be asked for in the chat; a request that asks for nothing but such a filter (no measure and no other widget) is answered with a clarification that offers the chat way, and a request that also asks for a measure or a widget is built, with no Filter and an assumption that says the column has more than 50 values. The prompt version SHALL change.

Where a question is allowed, the line of `generate`, `repair`, `edit` and `edit-repair` SHALL be, word for word:

- When the request asks for nothing but a filter on a column with more than 50 distinct values (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune". When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.

and the line of `chat` and `chat-repair`, word for word:

- When the request asks for nothing but a filter on a column with more than 50 distinct values (no measure and no other widget), reply with one question that says the column has more than 50 values and offers asking for one value in a chat message. When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.

Each line SHALL replace the filter-only line before `filter-rule-and-case-fixes` in its place, and SHALL name no table, column, dataset or eval case of the seeds. Where no question is allowed, neither line is in the prompt.

#### Scenario: A filter on a 200-value column

- **WHEN** the request is "leads per stage, with a filter by lead name" and the lead name column has about 200 values
- **THEN** the dashboard has no Filter on it and a widget's assumptions say so

#### Scenario: A filter on a short column

- **WHEN** the request asks for a filter by stage and the column has 6 values
- **THEN** the Filter is built as before

#### Scenario: A measure and a filter on a 200-value column

- **WHEN** the request is "Show the number of leads and a filter for the lead name." and a question is allowed
- **THEN** the instruction the prompt gives is a KpiCard with no Filter and an assumption that says the column has more than 50 values, not a question

#### Scenario: Nothing but the filter

- **WHEN** the request is "Add a filter for the lead name." and a question is allowed
- **THEN** the instruction the prompt gives is one clarification that says the column has more than 50 values and offers asking for one value in a chat message

#### Scenario: The line in its place

- **WHEN** the six kinds are built with a question allowed and with none
- **THEN** with a question allowed each system message holds its line once, right after the forecast line, and not the line before this change; with none it holds neither
