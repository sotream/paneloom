## ADDED Requirements

### Requirement: Undo of a turn keeps working with the restore rules

Undo of a turn (`POST /dashboards/:id/revert` with `{ toVersion: <the version before the turn> }`, see "Undo is an icon button on the latest change") SHALL behave as today under the rules of "Versions and revert" in `dashboards-api` that make a repeated restore add nothing and a restore of another version replace the restore row. The turn is the current version and is an AI version (reason `generate` or `edit`), never a `revert`, so its Undo adds a `revert` version restoring the version before it, with `restoredFrom` and the row text "Restored the version from …" in Version history, as today. A second request for the same version (Undo pressed twice, or a repeated request) SHALL add no version: its answer is `200` with the current dashboard, and the panel shows "Undone" once. After Undo, Version history SHALL show the version before the turn as "Restored" until the dashboard changes, as after a restore from the list. An Undo never replaces a restore row (when Undo is offered the current version is an AI version), and a restore from Version history after an Undo replaces the row the Undo wrote, because both are restore rows of an unchanged dashboard.

#### Scenario: Undo of the latest turn

- **GIVEN** the current version 7 was written by an AI turn
- **WHEN** the person presses Undo
- **THEN** `POST .../revert` has `{ toVersion: 6 }`, version 8 is added with the reason `revert`, the actions line reads "Version 7 · Undone", the dashboard shows version 6's document, and in Version history the row of version 6 reads "Restored"

#### Scenario: Undo requested twice

- **WHEN** the revert of Undo is sent twice for the same turn
- **THEN** one version is added and both answers are `200`

#### Scenario: Undo after a restore from History

- **GIVEN** the person restored version 3 from Version history (version 8), then the AI answered (version 9)
- **WHEN** the person presses Undo on version 9
- **THEN** version 10 is added restoring version 8, and versions 8 and 9 stay in the list

#### Scenario: Restore after Undo

- **GIVEN** Undo made version 8 (restored from 6) and nothing has changed
- **WHEN** the person restores version 3 from Version history
- **THEN** version 9 replaces version 8 and the list holds one restore row, "Restored the version from <date of version 3>, HH:mm"
