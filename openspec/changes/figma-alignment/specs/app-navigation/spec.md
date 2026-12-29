## ADDED Requirements

### Requirement: An empty dashboard shows no update time

The meta line of a dashboard with no widget SHALL show its source and "no widgets yet", with no update time.

#### Scenario: No widgets

- **WHEN** a dashboard has no widget
- **THEN** the line has no "Updated"

### Requirement: Space in empty states

The actions of an `EmptyState` SHALL be `space-6` under its text. On Dashboards, "No dashboards found" SHALL be `space-8` under the toolbar row, in place of the distance of the grid.

#### Scenario: No results

- **WHEN** a search matches nothing
- **THEN** the state starts 48 px under the toolbar
