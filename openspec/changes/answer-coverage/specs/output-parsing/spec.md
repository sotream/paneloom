## ADDED Requirements

### Requirement: A chat question can carry the rows of its options

In a chat turn the clarification MAY have a third key `rows`: `{ "table", "filters" }`, where `filters` has one list of query conditions per option, in order, on columns of that table. This extends "it needs exactly the keys question and options". A `rows` of any other shape SHALL be dropped and the question read without it, with no issue and no repair. `generate`, `repair`, `edit` and `edit-repair` SHALL read the key as before.

#### Scenario: A question with rows

- **WHEN** a chat question has three options and `rows.filters` has three lists, the last one empty
- **THEN** the result has the question, the options and `rows`

#### Scenario: A list is missing

- **WHEN** there are three options and two lists
- **THEN** the result is the question with its options and no `rows`

#### Scenario: Options cut to three

- **WHEN** four options and four lists come back
- **THEN** the first three of both are kept

#### Scenario: Outside the chat

- **WHEN** a `generate` answer has the key
- **THEN** it is `invalid_clarification`, as today

### Requirement: Rows beside the clarification

In a chat turn, an answer with `rows` next to `clarification`, with or without `outcome` `"clarification"`, SHALL be read as if `rows` were inside it; a valid `rows` inside wins. A `rows` of any other shape SHALL be dropped there too, with no issue and no repair. This extends "exactly the keys `outcome` and `clarification`" of "A chat question that carries its outcome"; any other extra key SHALL be read as before.

#### Scenario: The form of the billed screen

- **WHEN** a chat turn gets `{"outcome":"clarification","clarification":{"question":"Which?","options":["A","B"]},"rows":{"table":"bills","filters":[[{"field":"paid","op":"eq","value":true}],[]]}}`
- **THEN** the turn ends with `outcome` `"clarify"` and `rows`, after one provider call

#### Scenario: A bad list beside it

- **WHEN** the same answer has one list for two options
- **THEN** the result is the question with its options and no `rows`, after one provider call
