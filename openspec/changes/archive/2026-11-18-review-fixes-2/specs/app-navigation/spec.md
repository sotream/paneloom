## ADDED Requirements

### Requirement: New dashboard is created once

From the click on a New dashboard button (the top bar's, the one of an empty Dashboards page, or a source card's "Create dashboard") until the new dashboard is on screen, the buttons SHALL be disabled with a spinner and `aria-busy="true"`, so that a second click cannot make a second dashboard. The state SHALL end when the dashboard is shown, when its creation failed, or when there is nothing to create (no source, a viewer), and SHALL NOT outlast the page that began it. The spinner SHALL be drawn by the app with design tokens, still with reduced motion, and SHALL NOT be a design-system change.

#### Scenario: A double click

- **WHEN** an editor presses New dashboard twice in quick succession
- **THEN** exactly one `POST /api/v1/dashboards` is sent and the second press finds a disabled button

#### Scenario: The create fails

- **WHEN** the create is refused
- **THEN** the button is enabled again and the page shows the error with "Try again"
