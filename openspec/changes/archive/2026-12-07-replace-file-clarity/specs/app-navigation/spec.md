## ADDED Requirements

### Requirement: A dashboard card marks widgets that need editing

`DashboardCard` SHALL take the number `needsEditing` (the row's `brokenWidgets`, absent for a person who may not edit the dashboard, see `dashboards-api`). When it is above 0 the card SHALL show one more line under the meta line: the `triangle-alert` icon at 12 px in `status-warning` (`aria-hidden`), `space-1` before the text "<n> widgets need editing" ("1 widget needs editing"), in `label` and `text-default`, one line with an ellipsis. Where the Dashboards page shows a search match line (`dashboards-page-tools`), that line SHALL come after this one. When `needsEditing` is `0` or absent no line and no space is added, so cards without it keep their height. The line is text, not a button: the card stays one link to the dashboard.

#### Scenario: Two widgets

- **WHEN** a card has `needsEditing` `2`
- **THEN** it shows, under "Shop orders · 4 widgets · Updated 1 h ago", the line "2 widgets need editing" with the warning icon

#### Scenario: One widget

- **WHEN** `needsEditing` is `1`
- **THEN** the line reads "1 widget needs editing"

#### Scenario: Nothing to fix, or not an editor

- **WHEN** `needsEditing` is `0` or absent
- **THEN** the card has no such line

#### Scenario: With a search match

- **WHEN** the card has `needsEditing` `2` and a search match line
- **THEN** the order under the meta line is the marker, then the match line

#### Scenario: It goes away

- **WHEN** the widgets are edited to fit or removed and the Dashboards page is shown again
- **THEN** the card has no marker
