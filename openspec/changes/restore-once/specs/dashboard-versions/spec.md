## MODIFIED Requirements

### Requirement: A dashboard keeps its newest 500 versions

When a new version is written, the oldest versions of that dashboard beyond the newest 500 rows SHALL be deleted in the same transaction, so a dashboard holds at most 500 versions. The limit counts rows, not version numbers: a restore that replaces the restore row (see "Versions and revert" in `dashboards-api`) leaves a gap in the numbers and does not use up the limit, and a chain of such restores deletes no older version. The current version is never deleted. `GET .../versions/:version` and a revert to a deleted version answer `404` `version_not_found`.

#### Scenario: The 501st version

- **GIVEN** a dashboard with versions 1 to 500
- **WHEN** a version is saved
- **THEN** it holds versions 2 to 501, and `GET .../versions/1` is `404`

#### Scenario: A chain of restores keeps the older versions

- **GIVEN** a dashboard with 500 rows, the newest a restore row of an unchanged dashboard
- **WHEN** another version is restored and replaces that row
- **THEN** it still holds 500 rows, the oldest version is not deleted, and the numbers have a gap where the replaced row was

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
