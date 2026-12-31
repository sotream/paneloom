## ADDED Requirements

### Requirement: A centred error message

In the `error` state the icon with the title, and the reason under them, SHALL be centred horizontally and vertically in the body, the text centred too (Figma 139:32). The footer and its action stay where they are, and “The reason of an error is always visible” still holds. This replaces “start-aligned” of “States” for `error`; `empty` is unchanged.

#### Scenario: An error

- **WHEN** a widget 4 rows high fails
- **THEN** the icon, the title and the reason are in the middle of the body and the action is at the right of the footer

#### Scenario: Two rows high

- **WHEN** a widget 160 px high fails with a reason of two lines
- **THEN** the title, both lines and the footer are visible and nothing is clipped
