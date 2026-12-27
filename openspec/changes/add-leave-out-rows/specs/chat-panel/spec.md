## ADDED Requirements

### Requirement: The row finding card

The panel SHALL draw `propose_rows` as a card with the finding's text and one right-aligned row: `Show rows` and `Keep` (`ghost`), then `Leave out` (`secondary`), size `s`. Buttons show only on the latest row finding that is undecided, while no turn runs, to a person who can edit. `Leave out` ends with a result line "Version N" with Undo, as any change. A pick in flight disables the row.

#### Scenario: An editor

- **WHEN** a finding arrives
- **THEN** the three buttons show in that order

#### Scenario: Decided

- **WHEN** the finding is decided
- **THEN** its card has no buttons
