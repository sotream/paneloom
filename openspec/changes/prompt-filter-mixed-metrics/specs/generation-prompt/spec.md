## ADDED Requirements

### Requirement: Filter a table that mixes quantities

The system prompt SHALL tell the model that when a table has a column naming the kind of quantity held in another column and the request is about one quantity, the query MUST filter the naming column to that quantity with an `eq` filter. The prompt versions SHALL be 3.

#### Scenario: A request about one quantity

- **WHEN** the schema has a table with a `metric` column and a `value` column and the request is "highest memory usage"
- **THEN** the system prompt contains the rule, so the model has the instruction to add a filter on `metric`

#### Scenario: Version

- **WHEN** the prompts are built
- **THEN** `generate`, `repair`, `edit` and `edit-repair` have version 3 and share the same system text

#### Scenario: No change to validation

- **WHEN** a query without such a filter is validated
- **THEN** the validator result is unchanged
