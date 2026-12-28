## ADDED Requirements

### Requirement: The chat budget grows with a big dashboard

For an unscoped `chat` or `chat-repair` prompt whose `<dashboard>` JSON is over 3 000 characters, the budget SHALL be the larger of 24 500 and the length of the parts that are not tables plus 8 000, and at most 39 000. Every other prompt SHALL be byte for byte as before.

#### Scenario: A small dashboard

- **WHEN** a chat prompt is built for a dashboard of 1 200 characters
- **THEN** its budget is 24 500 and its messages are those built before this change

#### Scenario: Twenty-four widgets

- **GIVEN** a source of one table with 21 columns, 24 widgets and 12 turns of history
- **WHEN** the chat prompt and its repair prompt with a 6 000 character previous answer are built
- **THEN** both hold the table with all 21 columns and are at most 39 000 characters

### Requirement: Old history and the previous answer give way to the schema

When such a prompt cannot keep 8 000 characters for the schema within 39 000, the builder SHALL first drop the oldest history turns, keeping at least the last 2, and then, in a repair, cut the previous answer further, keeping at least 1 000 characters of it.

#### Scenario: A very large dashboard

- **GIVEN** a dashboard and history that leave less than 8 000 characters under 39 000
- **WHEN** the chat prompt is built
- **THEN** the oldest turns are missing from `<history>`, the last 2 are there and the dashboard is whole

### Requirement: A chat call always carries a table

`chatTurn` SHALL NOT send a chat or chat-repair prompt whose schema block holds no table. The turn SHALL fail with `prompt_too_large` instead. A selection call already made for the turn stays in the trace.

#### Scenario: Nothing fits

- **GIVEN** a dashboard so large that no table fits beside it
- **WHEN** a turn runs
- **THEN** it fails with `prompt_too_large` and no chat call reaches the provider
