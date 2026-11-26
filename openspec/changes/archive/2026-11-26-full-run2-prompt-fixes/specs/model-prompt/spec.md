## ADDED Requirements

### Requirement: The widget key lists name assumptions

This requirement extends "The shortened system text". The widget key list of the dashboard shape (`generate`, `repair`), of the changes shape of unscoped `chat` and `chat-repair`, and of the replacement widget of scoped `chat` SHALL end with `"assumptions"`, after `"confidence"`, in every family and with or without a question allowed. `edit` and `edit-repair` SHALL NOT change for this, and no other key SHALL move.

#### Scenario: The dashboard shape

- **WHEN** a `generate` or `repair` system message is built
- **THEN** it holds, word for word, `- The answer is a dashboard description: { "version": 2, "title": <string>, "widgets": [ { "id", "component", "props", "query", "layout", "confidence", "assumptions" } ] }.` (172 characters; it was 157, without `, "assumptions"`)

#### Scenario: The unscoped chat changes shape

- **WHEN** an unscoped `chat` or a `chat-repair` system message is built
- **THEN** its changes line starts `- Changes: { "outcome": "changes", "text": <one sentence of at most 200 characters on what you did>, "title"?: <a new dashboard title>, "widgets": [ { "id", "component", "props", "query", "layout", "confidence", "assumptions" }, ... ] }.` and the rest of the line is unchanged (506 characters; it was 491)

#### Scenario: The scoped chat widget

- **WHEN** a scoped `chat` system message is built
- **THEN** its changes line starts `- Changes: { "outcome": "changes", "text": <one sentence of at most 200 characters on what you did>, "widget": { "id", "component", "props", "query", "layout", "confidence", "assumptions" } }, the replacement widget.` and the rest of the line is unchanged (368 characters; it was 353)

#### Scenario: Edit unchanged

- **WHEN** `edit` and `edit-repair` are built
- **THEN** their answer line is still `- The answer is the replacement widget as one JSON object, with the same "id" as the widget you were given.`
- **AND** the phrase `"layout", "confidence" }` (a key list without `"assumptions"`) is in none of the 56 system messages of the hash table

### Requirement: The assumptions checklist names a Filter that is not built

This requirement extends "The shortened system text". The assumptions line of every system message (`- Every widget except a Filter carries "assumptions"` and, in `edit` and `edit-repair`, `- The replacement widget carries "assumptions"`) SHALL list a Filter that was asked for but is not built among the things an assumption covers, in every family and with or without a question allowed. The Filter line and both filter-only lines SHALL be unchanged.

#### Scenario: The line

- **WHEN** a `generate`, `repair`, `chat` (unscoped or scoped) or `chat-repair` system message is built
- **THEN** it holds, word for word, `- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded, a Filter asked for but not built; no number from the data, no instruction.` (284 characters; it was 250, with `what is excluded; no number`)
- **AND** an `edit` or `edit-repair` system message holds the same line starting `- The replacement widget carries "assumptions"` (278 characters; it was 244)

#### Scenario: A measure and a filter on a 200-value column

- **WHEN** the request is "Show the number of leads and a filter for the lead name." and the lead name column has more than 50 values
- **THEN** the instruction the prompt gives is a KpiCard with no Filter, and an assumption of it that says the column has more than 50 values, in the first answer

#### Scenario: Named nothing of a seed

- **WHEN** the changed line is checked against the word lists of "Named nothing of a seed"
- **THEN** it names no seed word

### Requirement: The chat question carries its outcome in the prompt

This requirement extends "The shortened system text". Where a question is allowed, the `chat` (unscoped and scoped) and `chat-repair` system messages SHALL show the question as `{ "outcome": "clarification", "clarification": { … } }`, and case (2) of the decision line SHALL say "reply with a clarification". The two chat examples SHALL keep the plain form. `generate`, `repair`, `edit` and `edit-repair` SHALL NOT change for this.

#### Scenario: The clarification line

- **WHEN** a `chat` (unscoped or scoped) or `chat-repair` system message is built with a question allowed
- **THEN** it holds, word for word, `- If the request cannot be done without a choice from the person, reply instead with { "outcome": "clarification", "clarification": { "question": <string>, "options": [<2 or 3 strings>] } } and nothing else. The chosen option comes back as the next message.` (257 characters; it was 229, without `"outcome": "clarification", `)

#### Scenario: The decision line

- **WHEN** the same messages are built
- **THEN** the decision line holds `does not have): reply with a clarification. (3) Only when it is a question about the dashboard` and not `reply with a question.` (484 characters; it was 479)

#### Scenario: The examples keep the plain form

- **WHEN** the same messages are built
- **THEN** the example line still holds `is answered with { "clarification": { "question": "There is no genre column. Which one do you want?"` and `so the answer is { "clarification": { "question": "Top by which measure?"`

#### Scenario: Generate and edit unchanged

- **WHEN** `generate`, `repair`, `edit` and `edit-repair` are built
- **THEN** none holds `"outcome": "clarification"` or `reply with a clarification`, and their clarification line is unchanged

#### Scenario: A vague request in the chat

- **WHEN** the request is "Show me the best ones." on a dashboard with three widgets, and a question is allowed
- **THEN** the instruction the prompt gives is a clarification with 2 or 3 options, in either the wrapped or the plain form, and not `"outcome": "message"`
