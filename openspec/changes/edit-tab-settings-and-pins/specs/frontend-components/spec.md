## ADDED Requirements

### Requirement: An icon button with its own tooltip and the pin and undo icons

`IconButton` SHALL accept an optional `tooltip`; its tooltip text SHALL be `tooltip` when given and the `aria-label` otherwise, and its accessible name SHALL stay the `aria-label`. The design system SHALL export a filled pin (the Lucide `Pin` with `fill="currentColor"`), an outline pin and the Lucide `Undo2` as icons for `IconButton`, drawn from the bundled `lucide-react` (no asset is fetched at run time), with stories and tests in light and dark.

#### Scenario: A tooltip that differs from the name

- **WHEN** an `IconButton` has `aria-label` "Pin Title" and `tooltip` "Not pinned: AI can change this"
- **THEN** the button's name is "Pin Title" and the tooltip shows "Not pinned: AI can change this"

#### Scenario: No tooltip given

- **WHEN** `tooltip` is absent
- **THEN** the tooltip text is the `aria-label`, as before

### Requirement: A SegmentedControl

The design system SHALL provide a `SegmentedControl`: a `radiogroup` of 2 to 4 radio segments with one selected, a visible `label` that is also the group's accessible name, `value`, `onChange`, `options` and `disabled`. The arrow keys SHALL move and select, Home and End SHALL go to the ends, and the selected segment SHALL be the one tab stop. It SHALL use existing tokens in light and dark and have stories and tests.

#### Scenario: Keyboard

- **WHEN** focus is on the selected segment and Right is pressed
- **THEN** the next segment is selected and `onChange` is called with its value

#### Scenario: Name

- **WHEN** it has `label` "Which change is good"
- **THEN** the group is named "Which change is good" and each segment is a radio with its text
