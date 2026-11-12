## ADDED Requirements

### Requirement: An icon button with its own tooltip and the pin and undo icons

`IconButton` SHALL accept an optional `tooltip`; its tooltip text SHALL be `tooltip` when given and the `aria-label` otherwise, and its accessible name SHALL stay the `aria-label`. The design system SHALL export a filled pin (the Lucide `Pin` with `fill="currentColor"`), an outline pin and the Lucide `Undo2` as icons for `IconButton`, drawn from the bundled `lucide-react` (no asset is fetched at run time), with stories and tests in light and dark.

#### Scenario: A tooltip that differs from the name

- **WHEN** an `IconButton` has `aria-label` "Pin Title" and `tooltip` "Not pinned: AI can change this"
- **THEN** the button's name is "Pin Title" and the tooltip shows "Not pinned: AI can change this"

#### Scenario: No tooltip given

- **WHEN** `tooltip` is absent
- **THEN** the tooltip text is the `aria-label`, as before
