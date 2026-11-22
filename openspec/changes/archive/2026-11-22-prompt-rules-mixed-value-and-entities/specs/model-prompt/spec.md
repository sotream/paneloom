## ADDED Requirements

### Requirement: The prompt asks about mixed quantities and things the schema does not record

Where a question is allowed (`priorClarifications` below 2), the clarification rules of the system message SHALL gain three lines, the same text in the three kinds that answer a request: in `generate` and `edit` directly after the line of "The prompt gives the size of a question" (which follows the first clarification line, the one that ends "otherwise do not ask."), and in `chat` directly after the line that begins "Ask when the request names a column, a table or a measure that the schema does not have". The repair kinds (`repair`, `edit-repair`, `chat-repair`) SHALL NOT hold them: a repair fixes a given answer against the listed issues and is not the place for a new reason to ask (it keeps the line of "The prompt gives the size of a question", because a repair where a question is allowed may still answer with one, and the flow accepts it). The lines SHALL be, word for word:

1. `- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names none of those kinds. The question asks which kind; the options are kinds from that column's values. Never add or average different kinds together and never pick one yourself. A request that names a kind is answered, and counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.`
2. `- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.`
3. `- Example from another domain: in a weather table where "figure" holds temperature, rainfall or wind speed, told apart by "kind", "average figure per station" is a question "Which figure?" with the options "Temperature", "Rainfall" and "Wind speed", while "average rainfall per station" is answered. In a clinic with only an appointments table and no patient column, "cost per patient" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients.`

Where no question is allowed, the system message SHALL hold none of the three lines. With the three lines, the line of "The prompt gives the size of a question" and the four lines of "The prompt says what a view is and how a table shows records" removed, every system message, with or without a question allowed, SHALL equal, byte for byte, that of the same input before this change. The lines SHALL name no table, column, value or dataset of a seed, no database and no dialect, and their examples SHALL come from domains that no eval case uses (weather, a clinic). The lines SHALL NOT be in `sharedRules`, and SHALL NOT say how to filter a kind that the request names: a request that names one is answered under the rules that exist.

#### Scenario: The lines are in the three kinds that answer a request

- **WHEN** the six kinds are built with `priorClarifications` 0, for a schema with no relation and no data checks, with a relation, with data checks, and with both
- **THEN** the system messages of `generate`, `edit` and `chat` hold the three lines once, in the place named above; those of `repair`, `edit-repair` and `chat-repair` hold none of them and hold the line of "The prompt gives the size of a question"; and removing the lines of this change gives the system message of the same input before this change

#### Scenario: No question allowed, no lines

- **WHEN** the six kinds are built with `priorClarifications` 2
- **THEN** no message holds any of the three lines, and with the four lines of "The prompt says what a view is and how a table shows records" removed the messages equal those before this change

#### Scenario: General, not tailored

- **WHEN** the system message is searched for `metric`, `host`, `cpu`, `memory`, `disk`, `lead`, `customer`, `lifetime`, `stage`, `infra`, `crm` and `helpdesk`
- **THEN** none is found in the three lines

#### Scenario: Mixed quantities, none named

- **WHEN** the scripted answer of `infra-average-value-per-host` (a clarification whose options are CPU, memory and disk) is checked
- **THEN** the case passes, its `options_among` check included

#### Scenario: A kind is named

- **WHEN** the offline run checks `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts` and the other `infra-*` cases that name CPU, memory or disk
- **THEN** each still expects a dashboard (`status` ok), and no check of them is changed by this change

### Requirement: The prompt gives the size of a question

Where a question is allowed (`priorClarifications` below 2), the clarification rules SHALL gain one line, the same text in all six kinds: in `generate`, `repair`, `edit` and `edit-repair` directly after the first clarification line (the one that ends "otherwise do not ask."), and in `chat` and `chat-repair` directly after the line that begins "- If the request cannot be done without a choice from the person". The line SHALL be, word for word:

`- A question is at most 200 characters and each option at most 80: an option names one choice in a few words and does not explain it.`

The two numbers SHALL be the limits that `parseModelOutput` applies to a clarification (`output-parsing`), so a question the line allows is never rejected for its length. Where no question is allowed, no message holds the line. The selection prompt (`select@2`) does not get it.

#### Scenario: In the six kinds, once

- **WHEN** the six kinds are built with `priorClarifications` 0 and with 2, for the four families of `prompt-builder` "Prompt versions of the question and widget rules"
- **THEN** with 0 each system message holds the line once, in the place named above; with 2 none holds it

#### Scenario: The numbers are the parser's

- **WHEN** a clarification with a question of 200 characters and options of 80 is parsed, and one with a question of 201 or an option of 81
- **THEN** the first is a valid clarification and the second is `invalid_clarification`

### Requirement: The prompt says what a view is and how a table shows records

In all six kinds and all four families, with or without a question allowed, the shared rules (`sharedRules`) SHALL gain four lines. The first SHALL come directly after the line "- Every array of a query is required, also when empty.", and the other three directly after the line that begins "- A Filter with "control"", before the lines of the data checks. The lines SHALL be, word for word:

1. `- A table whose "kind" is "view" is a view: a stored query prepared in the database. When a view holds every column and row the request needs, build the query on the view rather than on its base tables.`
2. `- A delta column shows the change of its field against "previous", not the value. Each alias is one column, so the delta's alias gets no second, plain column. The measure named in "previous" needs no column of its own.`
3. `- A list of records (a DataTable with no measure) shows a date or time column as it is stored: its dimension has no "bucket". A bucket groups rows by period, for counts and totals over time; it is not for showing when one record happened.`
4. `- Example from another domain: in a library, "the ten latest loans with title and date" is a DataTable whose dimensions are title and loaned_at with no bucket, ordered by loaned_at desc with limit 10; "late days against the average late days, per branch" has one delta column with the field late_days and "previous" avg_late_days, and no second column with the alias late_days.`

The view line gives step 2 the preference that the selection prompt (`prompt-builder` "The table selection prompt") gives step 1, in words that also leave out a view that lacks a needed column or row (a near miss, or a legacy view over other rows); the schema block already carries `"kind"` for every table. The lines SHALL name no table, column, value or dataset of a seed, no database and no dialect, and SHALL NOT contain the word `clarification`. The catalog text (`describeCatalog`, `@paneloom/catalog`) SHALL NOT change.

#### Scenario: In all kinds and families

- **WHEN** the six kinds are built with `priorClarifications` 0 and 2, for a schema with no relation and no data checks, with a relation, with data checks, and with both
- **THEN** each system message holds the four lines once, in the places named above

#### Scenario: Not without a question either

- **WHEN** the six kinds are built with `priorClarifications` 2
- **THEN** each system message holds the four lines, no message contains `clarification` in any case, and removing the four lines gives the system message of the same input before this change

#### Scenario: General, not tailored

- **WHEN** the four lines and the line of "The prompt gives the size of a question" are searched for `lead`, `stage`, `created_at`, `amount`, `recent`, `carrier`, `shipment`, `rpt_`, `web_orders`, `crm`, `erp`, `enterprise` and `shop`
- **THEN** none is found

#### Scenario: The catalog is unchanged

- **WHEN** `describeCatalog()` is compared with its output before this change
- **THEN** it is equal, and `packages/catalog/schema/catalog.v2.json` is unchanged
