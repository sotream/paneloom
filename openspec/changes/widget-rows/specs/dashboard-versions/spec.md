## ADDED Requirements

### Requirement: A layout change adds no version

Moving or resizing a widget SHALL add no row to Version history: the new layout is saved into the current version (`dashboards-api` "Save the layout into the current version"). Restoring a version SHALL bring back the whole version, including its last saved layout. Removing a widget SHALL still add a version. The versions list, a version's actor, its reason and its time SHALL NOT change when its layout is saved; the dashboard's `updatedAt` SHALL. The widget's History in the inspector SHALL show no entry for a move or a resize.

#### Scenario: Moves leave the history alone

- **WHEN** an editor moves two widgets and resizes a third
- **THEN** Version history has the same rows as before, and the current version shows the new layout

#### Scenario: Restore

- **GIVEN** version 3 was arranged by hand and then version 4 was stored by a chat turn
- **WHEN** the person restores version 3
- **THEN** the new version has the widgets of version 3 in the layout last saved into version 3

#### Scenario: A removal

- **WHEN** a widget is removed
- **THEN** Version history has one row more
