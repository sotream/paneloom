## ADDED Requirements

### Requirement: A widget can name its unasked filters

A widget SHALL accept an optional `unasked`: distinct indexes of its `query.filters`, each below their number, at most 20. Only code SHALL write it; what a model answers in it SHALL be dropped. It SHALL NOT be pinnable or sent to a model. An absent key means that nothing is known. The key is additive: the dashboard version does not change.

#### Scenario: A valid mark

- **WHEN** a widget with two filters has `unasked` `[1]`
- **THEN** it validates at the present version

#### Scenario: An index with no filter

- **WHEN** a widget with two filters has `unasked` `[2]` or `[1, 1]`
- **THEN** validation fails and names `/unasked`

#### Scenario: The prompt does not change

- **WHEN** a chat prompt is built for a dashboard with the key and for the same one without it
- **THEN** both prompts are equal
