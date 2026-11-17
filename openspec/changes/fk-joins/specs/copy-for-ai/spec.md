## ADDED Requirements

### Requirement: Copy for AI says what was joined and nothing about relations

This requirement extends "Text for another AI tool". For a widget with joins, the "What it shows" block SHALL have a `- Joins: <the joined line of query details>` line after Period and Filters, and `sql` SHALL be the widget's SQL with its joins. The schema lines (`table`, then `  column: type`) SHALL be exactly what they were: no relation, no key column, no constraint name, no index fact, and no hidden column. A viewer SHALL get the same text as an editor. For a widget with no join the text SHALL be byte-equal to what it was.

#### Scenario: A joined widget

- **WHEN** the copy route is called for "revenue by region" with a join
- **THEN** `forAi` has the line `- Joins: customers`, `sql` has `LEFT JOIN`, and no line of the schema holds `fk`, `references`, `->` or a key column mark

#### Scenario: Unchanged without joins

- **WHEN** the existing copy tests run
- **THEN** every `forAi`, `sql` and `parts` equals what it was
