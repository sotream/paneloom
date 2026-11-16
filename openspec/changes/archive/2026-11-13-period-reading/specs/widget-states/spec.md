## ADDED Requirements

### Requirement: The reason for the period

When the empty state is "This period is outside the data" and the widget has a `periodReading`, the subline SHALL continue after the bounds with " AI read “<said>” as <chose>." Without a `periodReading` the subline SHALL be the bounds only.

#### Scenario: February read as 2025

- **WHEN** a widget has the period 1 to 28 Feb 2025, returns no rows, the data runs from 3 Jan to 25 Mar 2026 and `periodReading` is `{ said: "February", chose: "2025" }`
- **THEN** the subline reads "Data covers 3 Jan – 25 Mar 2026. AI read “February” as 2025."

#### Scenario: A person chose the period

- **WHEN** the widget has no `periodReading`
- **THEN** the subline is "Data covers 3 Jan – 25 Mar 2026." only
