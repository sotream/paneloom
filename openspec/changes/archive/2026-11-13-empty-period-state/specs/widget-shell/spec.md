## ADDED Requirements

### Requirement: A centred empty message

`WidgetShell` SHALL accept `emptyCentred`. In the `empty` state with it the title and the detail SHALL be centred horizontally and vertically in the body (text centred, the title in `body-strong`, the detail in `label`); the footer and its action SHALL be unchanged. Without it the empty state SHALL be as before.

#### Scenario: Centred

- **WHEN** the state is `empty` with `emptyCentred`, a title and a detail
- **THEN** both are centred in the body and the action is in the footer

#### Scenario: Not set

- **WHEN** `emptyCentred` is absent
- **THEN** the empty state is as before
