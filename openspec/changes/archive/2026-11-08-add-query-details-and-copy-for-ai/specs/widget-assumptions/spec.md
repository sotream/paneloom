## ADDED Requirements

### Requirement: Assumptions

A widget SHALL accept an optional `assumptions`: at most 6 sentences of 1 to 160 characters that pass the catalog's safe-text rule. Only a model SHALL write it. It SHALL NOT be pinnable, and a dashboard saved without it SHALL stay valid at version 1.

#### Scenario: A valid list

- **WHEN** a widget has the assumptions "Latest month is Nov 2026" and "Higher is better"
- **THEN** the widget validates

#### Scenario: Too many or too long

- **WHEN** a widget has 7 assumptions, or one of 161 characters, or one with a control character
- **THEN** validation fails and names `/assumptions/<index>` or `/assumptions`

#### Scenario: An old dashboard

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is valid at version 1
