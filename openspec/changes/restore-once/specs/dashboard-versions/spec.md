## ADDED Requirements

### Requirement: The versions list says whether the last restore still stands

`GET /api/v1/dashboards/:id/versions` SHALL return on the newest entry (the current version) `restoredUnchanged`, a boolean, and SHALL return no such field on any other entry. It SHALL be `true` exactly when the current version has the reason `revert`, the version it restored (`restoredFrom.version`) still exists, and the document of the current version equals (deep equality, after `readDocument`, leaving out the title: a restore does not change the name, issue 943) the document of that version: the condition of "Versions and revert" in `dashboards-api` under which a revert of that version adds nothing. It SHALL be `false` otherwise: the current version is not a revert, the restored version was deleted by "A dashboard keeps its newest 500 versions", or the document changed, including a layout saved into the current version with no new version. The field SHALL be readable by every role that can read the dashboard (the level `view`) and SHALL be present with or without `?widgetId` whenever the current version is in the answer. Nothing else in the list changes. No column is added, so no upgrade fixture is needed. The client SHALL draw "Restored" on the row of `restoredFrom.version` of the newest entry exactly when `restoredUnchanged` is true.

#### Scenario: Just restored

- **GIVEN** the current version 6 restored version 3 and the dashboard has not changed
- **WHEN** the list is read
- **THEN** the entry of version 6 has `restoredUnchanged` `true` and `restoredFrom` `{ version: 3, ... }`, and no other entry has the field

#### Scenario: Changed since

- **WHEN** a widget is moved (the layout is saved into version 6) or a new version is saved, and the list is read
- **THEN** the newest entry has `restoredUnchanged` `false`

#### Scenario: Not a restore

- **WHEN** the current version is a `save`, an `edit` or an Undo of a widget
- **THEN** its `restoredUnchanged` is `false`

#### Scenario: The restored version is gone

- **GIVEN** the current version is a revert of a version that the 500-version limit has since deleted
- **WHEN** the list is read
- **THEN** `restoredUnchanged` is `false` and `restoredFrom` still holds `version` and `createdAt`

#### Scenario: A different name

- **GIVEN** the current version restored version 3, the dashboard has not changed otherwise, and its title differs from the title of version 3
- **WHEN** the list is read
- **THEN** `restoredUnchanged` is `true`
