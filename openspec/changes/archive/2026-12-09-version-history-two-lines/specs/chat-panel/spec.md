## ADDED Requirements

### Requirement: The collapse button has no fill at rest

The "Collapse Ask AI" button in the header of the expanded panel (named "Close Ask AI" in the sheet under 1024 px) SHALL have no fill at rest, although it has `aria-expanded="true"` (the panel is expanded, so the value is right); its fill SHALL NOT follow `aria-expanded`. Its hover and pressed fills SHALL be those of any `IconButton`. The strip’s "Open Ask AI" button (`aria-expanded="false"`) is unchanged. This is the designer’s #921 (point 4).

#### Scenario: At rest

- **WHEN** the Ask AI panel is expanded and the pointer is elsewhere
- **THEN** the "Collapse Ask AI" button has `aria-expanded="true"` and a transparent background (no `accent-wash`)

#### Scenario: Hover

- **WHEN** the pointer is over the button
- **THEN** it shows the `IconButton` hover fill, and the fill goes when the pointer leaves
