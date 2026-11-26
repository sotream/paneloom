## MODIFIED Requirements

### Requirement: The prompt says when not to build a Filter

The schema text SHALL give ` ~<n> distinct` after a column whose `distinct` is known and above 20, and the instructions SHALL say: a `select` or `multiselect` Filter only on a column with at most 50 distinct values; for a column with more, build no Filter and say in an assumption of the widget it would control that the column has more than 50 values and that one value can be asked for in the chat; a request that asks for nothing but such a filter (no measure and no other widget) is answered with a clarification that offers the chat way, and a request that also asks for a measure or a widget is built with no question, with no Filter and an assumption that says the column has more than 50 values. The prompt version SHALL change.

Where a question is allowed, the line of `generate`, `repair`, `edit` and `edit-repair` SHALL be the line of the scenario "The generate line builds first", word for word, and the line of `chat` and `chat-repair`, word for word:

- A request for nothing but a filter on a column with more than 50 distinct values (no measure, no other widget) gets one question that says the column has more than 50 values and offers asking for one value in the chat. When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.

Each line SHALL name no table, column, dataset or eval case of the seeds. Where no question is allowed, neither line is in the prompt.

Since `filter-line-build-first`, the `generate` line SHALL give the measure-and-filter case first and say that leaving the Filter out needs no choice from the user.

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

#### Scenario: The generate line builds first

- **WHEN** `generate`, `repair`, `edit` and `edit-repair` are built for the four families with 0 earlier clarifications
- **THEN** each holds once, word for word, the `generate` line:

  `- A request for a measure or a widget and also a filter on a column with more than 50 distinct values is built with no question: no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans). When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".`

  (580 characters; it was 456, with the filter-only case first)
- **AND** it holds `is built with no question: no Filter (follow the Filter rule above)` once, `leaving that Filter out needs no choice from the user` once, and `When it also asks for a measure or a widget, build that` nowhere
- **AND** its index is right after the forecast line, as before
- **AND** `chat` (unscoped and scoped) and `chat-repair` built the same way hold the chat line of this requirement once, unchanged, and `leaving that Filter out` nowhere

#### Scenario: The generate line says no question

- **WHEN** `generate`, `repair`, `edit` and `edit-repair` are built for the four families with 0 earlier clarifications
- **THEN** each holds `build that with no question and follow the Filter rule above` nowhere; its build branch is the line of "The generate line builds first"
- **AND** `chat` (unscoped and scoped) and `chat-repair` built the same way hold `build that and follow the Filter rule above` once and `with no question` nowhere

#### Scenario: Named nothing of a seed

- **WHEN** the `generate` line is checked against the word lists of "Named nothing of a seed"
- **THEN** it names no seed word; its example is from another domain ("loans and a filter by book title")

#### Scenario: The shortened system text reads the new line

- **WHEN** template G of "The shortened system text" is compared with a `generate` message built with a question allowed
- **THEN** its `[Q]` filter-only line reads as the `generate` line of this requirement, and no other line of the template differs for this change

### Requirement: The assumptions checklist names a Filter that is not built

This requirement extends "The shortened system text". The assumptions line of every system message (`- Every widget except a Filter carries "assumptions"` and, in `edit` and `edit-repair`, `- The replacement widget carries "assumptions"`) SHALL list a Filter that the Filter rule leaves out among the things an assumption covers (since `filter-line-build-first` in the words "a Filter left out by the Filter rule below", which name the rule and not the request), in every family and with or without a question allowed. The Filter line and the chat filter-only line SHALL be unchanged; the generate filter-only line is set by "The prompt says when not to build a Filter". The Filter line SHALL come after this line in every system message, so that "below" holds.

#### Scenario: The line

- **WHEN** a `generate`, `repair`, `chat` (unscoped or scoped) or `chat-repair` system message is built
- **THEN** it holds, word for word, `- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded, a Filter left out by the Filter rule below; no number from the data, no instruction.` (294 characters; it was 284 with `a Filter asked for but not built`, and 250 before `full-run2-prompt-fixes`)
- **AND** an `edit` or `edit-repair` system message holds the same line starting `- The replacement widget carries "assumptions"` (288 characters; it was 278, and 244 before `full-run2-prompt-fixes`)

#### Scenario: A measure and a filter on a 200-value column

- **WHEN** the request is "Show the number of leads and a filter for the lead name." and the lead name column has more than 50 values
- **THEN** the instruction the prompt gives is a KpiCard with no Filter, and an assumption of it that says the column has more than 50 values, in the first answer

#### Scenario: The old phrase is gone

- **WHEN** the 56 system messages of the hash table are built
- **THEN** none holds `a Filter asked for but not built`, and each holds `a Filter left out by the Filter rule below` once, before the Filter line `- A "select" or "multiselect" Filter only on a column with at most 50 distinct values`

#### Scenario: Named nothing of a seed

- **WHEN** the changed line is checked against the word lists of "Named nothing of a seed"
- **THEN** it names no seed word
