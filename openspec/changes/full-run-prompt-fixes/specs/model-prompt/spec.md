## MODIFIED Requirements

### Requirement: The prompt says when not to build a Filter

The schema text SHALL give ` ~<n> distinct` after a column whose `distinct` is known and above 20, and the instructions SHALL say: a `select` or `multiselect` Filter only on a column with at most 50 distinct values; for a column with more, build no Filter and say in an assumption of the widget it would control that the column has more than 50 values and that one value can be asked for in the chat; a request that asks for nothing but such a filter (no measure and no other widget) is answered with a clarification that offers the chat way, and a request that also asks for a measure or a widget is built with no question, with no Filter and an assumption that says the column has more than 50 values. The prompt version SHALL change.

Where a question is allowed, the line of `generate`, `repair`, `edit` and `edit-repair` SHALL be, word for word:

- When the request asks for nothing but a filter on a column with more than 50 distinct values (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune". When it also asks for a measure or a widget, build that with no question and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.

and the line of `chat` and `chat-repair`, word for word:

- When the request asks for nothing but a filter on a column with more than 50 distinct values (no measure and no other widget), reply with one question that says the column has more than 50 values and offers asking for one value in a chat message. When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.

Each line SHALL name no table, column, dataset or eval case of the seeds. Where no question is allowed, neither line is in the prompt.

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

#### Scenario: The generate line says no question

- **WHEN** `generate`, `repair`, `edit` and `edit-repair` are built for the four families with 0 earlier clarifications
- **THEN** each holds `build that with no question and follow the Filter rule above` once and `build that and follow the Filter rule above` nowhere
- **AND** `chat` (unscoped and scoped) and `chat-repair` built the same way hold `build that and follow the Filter rule above` once and `with no question` nowhere

#### Scenario: The shortened system text reads the new line

- **WHEN** template G of "The shortened system text" is compared with a `generate` message built with a question allowed
- **THEN** its `[Q]` filter-only line reads as the `generate` line of this requirement, and no other line of the template differs for this change

### Requirement: The chat rules are cut for room

Where a question is allowed, the `chat` (unscoped and scoped) and `chat-repair` system messages SHALL drop words of two lines that repeat another rule, so the room for the schema holds with the readable-names line. Since `full-run-prompt-fixes`, the words line SHALL say that words are for case (3) of the decision line only. `generate`, `repair`, `edit` and `edit-repair` SHALL NOT change for this.

#### Scenario: The chat room cut

- **WHEN** a `chat` (unscoped or scoped) or `chat-repair` system message is built with a question allowed
- **THEN** the question example line starts `- Example from another domain:`. It was `- A question is the whole answer and has exactly this form. Example from another domain:` (-58 characters: "and nothing else" of the clarification line already says it). A chat answer that wraps its question anyway is read by `output-parsing` "A chat question that carries its outcome"
- **AND** the words line is `- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only in case (3). Say plainly what you cannot do.`. It was `- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only for a question about the dashboard or for what no data could answer. Say plainly what you cannot do.` before `readable-names-model`, and `}. Say plainly what you cannot do.` after its cut (+18 characters against the cut). Case (3) is the decision line's "(3) Only when it is a question about the dashboard, or no data could answer it"
- **AND** with no question allowed neither line is in the message, as before

#### Scenario: Words only in case (3)

- **WHEN** the six kinds are built for the four families with 0 and with 2 earlier clarifications
- **THEN** with 0, each `chat` (unscoped and scoped) and `chat-repair` message holds `}, only in case (3). Say plainly what you cannot do.` once and the cut line `}. Say plainly what you cannot do.` nowhere, and its decision line still holds `(3) Only when it is a question about the dashboard`
- **AND** `generate`, `repair`, `edit` and `edit-repair` hold neither phrase, and with 2 earlier clarifications no message holds `only in case (3)`
