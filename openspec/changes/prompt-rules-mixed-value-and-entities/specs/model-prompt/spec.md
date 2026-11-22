## ADDED Requirements

### Requirement: The prompt asks about mixed quantities and things the schema does not record

Where a question is allowed (`priorClarifications` below 2), the clarification rules of the system message SHALL gain three lines, the same text in all six kinds: in `generate`, `repair`, `edit` and `edit-repair` directly after the first clarification line (the one that ends "otherwise do not ask."), and in `chat` and `chat-repair` directly after the line that begins "Ask when the request names a column, a table or a measure that the schema does not have". The lines SHALL be, word for word:

1. `- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names none of those kinds. The question asks which kind; the options are kinds from that column's values. Never add or average different kinds together and never pick one yourself. A request that names a kind is answered, and counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.`
2. `- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.`
3. `- Example from another domain: in a weather table where "figure" holds temperature, rainfall or wind speed, told apart by "kind", "average figure per station" is a question "Which figure?" with the options "Temperature", "Rainfall" and "Wind speed", while "average rainfall per station" is answered. In a clinic with only an appointments table and no patient column, "cost per patient" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients.`

Where no question is allowed, the system message SHALL hold none of the three lines and SHALL equal, byte for byte, that of the same input before this change. Apart from the three lines, the system message where a question is allowed SHALL equal that of the same input before this change, line for line. The lines SHALL name no table, column, value or dataset of a seed, no database and no dialect, and their examples SHALL come from domains that no eval case uses (weather, a clinic). The lines SHALL NOT be in `sharedRules`, and SHALL NOT say how to filter a kind that the request names: a request that names one is answered under the rules that exist.

#### Scenario: The lines are in all six kinds

- **WHEN** the six kinds are built with `priorClarifications` 0, for a schema with no relation and no data checks, with a relation, with data checks, and with both
- **THEN** each system message holds the three lines once, in the place named above, and removing them gives the system message of the same input before this change

#### Scenario: No question allowed, no lines

- **WHEN** the six kinds are built with `priorClarifications` 2
- **THEN** no message holds any of the three lines, and the messages, ids and stats equal those before this change

#### Scenario: General, not tailored

- **WHEN** the system message is searched for `metric`, `host`, `cpu`, `memory`, `disk`, `lead`, `customer`, `lifetime`, `stage`, `infra`, `crm` and `helpdesk`
- **THEN** none is found in the three lines

#### Scenario: Mixed quantities, none named

- **WHEN** the scripted answer of `infra-average-value-per-host` (a clarification whose options are CPU, memory and disk) is checked
- **THEN** the case passes, its `options_among` check included

#### Scenario: A kind is named

- **WHEN** the offline run checks `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts` and the other `infra-*` cases that name CPU, memory or disk
- **THEN** each still expects a dashboard (`status` ok), and no check of them is changed by this change
