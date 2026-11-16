## ADDED Requirements

### Requirement: The empty state's title and action are props

`WidgetShell` SHALL accept `emptyTitle` (default "No rows for this period") and `emptyAction` (`{ label, onClick }`). In the `empty` state the title SHALL be `emptyTitle`, the subline `emptyDetail` when given, and the footer button `emptyAction` when given; without `emptyAction` the footer SHALL keep today's "Widen to last 90 days" with `onWiden`.

#### Scenario: Custom text and action

- **WHEN** the state is `empty` with `emptyTitle` "No leads from 1 to 28 Feb 2025", `emptyDetail` "Data covers Jan–Mar 2026" and `emptyAction` "Change period"
- **THEN** the shell shows those three texts and the button calls the action

#### Scenario: Defaults

- **WHEN** the state is `empty` with none of the new props
- **THEN** the shell is as before
