## ADDED Requirements

### Requirement: Pressed state

`Button` and `IconButton` SHALL scale to 0.98 while pressed (`:active`), over `--motion-duration-fast` with `--motion-ease-standard`, and SHALL NOT change any colour, background, border or shadow for it. A disabled one SHALL NOT scale. Menu items and dashboard cards SHALL have no pressed state.

#### Scenario: A press

- **WHEN** the pointer is pressed on an enabled `Button`
- **THEN** it is scaled to 0.98 for as long as it is pressed and its colours are those it had before

#### Scenario: A disabled button

- **WHEN** the pointer is pressed on a disabled `IconButton`
- **THEN** it does not scale
