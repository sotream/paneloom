## MODIFIED Requirements

### Requirement: Exports are recorded

Every export that reaches the source SHALL write exactly one audit entry of kind `export`, after the query ends, whatever its result: `status` `ok`, `rejected` (the compiler refused the query, or the source's budget was spent), `refused` (the cost guard refused the plan, `422` `query_too_expensive`), `timeout` or `unreachable`. The rest is as `widget-data-export` stated it: the ids, the actor, `sql` and `params`, the `text` of an `ok` entry, no row, cell, header, title or file name, and no entry for a call refused before the query is attempted.

#### Scenario: A refused plan

- **GIVEN** a widget whose plan costs more than `QUERY_MAX_COST`
- **WHEN** it is exported
- **THEN** the answer is `422` `query_too_expensive` and one entry of kind `export` with status `refused` is written
