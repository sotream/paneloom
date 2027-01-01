## ADDED Requirements

### Requirement: The chat prompt asks for the filter of each option

Where a question is allowed, `chat` and `chat-repair` SHALL hold once, right after the line on the size of a question, the line of the scenario "The line", word for word. `generate`, `repair`, `edit` and `edit-repair` SHALL NOT change. The line SHALL name no table, column or value of a seed.

#### Scenario: The line

- **WHEN** a chat prompt with a question allowed is read
- **THEN** it holds:

  `- When the options count different rows of one table, "clarification" also has "rows": { "table": <table>, "filters": [<one list per option, in the same order: the query filters that answer would use, [] for every row>] }. Leave "rows" out when the options differ only in measure, column or grouping. An option that leaves rows out starts with "Only"; no option holds a number of rows or a date range, the app counts them. Example from another domain: the options "Only fines with tax", "Only fines without tax" and "Add them as stored" have "filters": [[{ "field": "tax_included", "op": "eq", "value": true }], [{ "field": "tax_included", "op": "eq", "value": false }], []].`

#### Scenario: No question allowed

- **WHEN** two questions were already asked
- **THEN** the prompt does not hold the line
