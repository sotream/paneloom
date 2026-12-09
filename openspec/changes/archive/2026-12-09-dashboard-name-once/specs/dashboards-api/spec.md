## ADDED Requirements

### Requirement: A restore keeps the dashboard's name

`POST /api/v1/dashboards/:id/revert` SHALL write the new version with the document of `toVersion` and the title of the current version: a restore brings back the widgets and the layout and never changes the name. This is the only difference from "Versions and revert" in the document the new version holds, and it applies to the restore that "Versions and revert" replaces or answers with no new version as well (restore-once leaves the title out of the comparison of documents for the same reason).

The body MAY carry `undoTurn`, a boolean (no other new key; anything but a boolean is `400`). It is sent only by the Undo of a turn in the chat panel. When it is `true`, the current version has the reason `edit` and `toVersion` is the version just before the current one, the new version SHALL take the title of `toVersion`, except when that title is exactly "Untitled dashboard" (the placeholder of an unnamed dashboard), in which case the current title stays. In every other case `undoTurn` has no effect. So Undo takes back a rename that the person asked for in the chat, and never a name that AI gave to an unnamed dashboard.

#### Scenario: Restore keeps the name

- **GIVEN** a dashboard now named "Sales" whose version 2 was named "Revenue overview"
- **WHEN** `POST /revert` with `{ toVersion: 2 }`
- **THEN** the new version has the widgets and layout of version 2 and the title "Sales", and `GET /dashboards` shows "Sales"

#### Scenario: Undo of a chat rename

- **GIVEN** version 4 is a chat turn (`edit`) that changed the title from "Revenue overview" to "Sales"
- **WHEN** `POST /revert` with `{ toVersion: 3, undoTurn: true }`
- **THEN** the new version has the title "Revenue overview"

#### Scenario: Undo of a turn that did not rename

- **GIVEN** version 4 is a chat turn that added a widget, and the title is "Sales" in versions 3 and 4
- **WHEN** `POST /revert` with `{ toVersion: 3, undoTurn: true }`
- **THEN** the new version has the title "Sales"

#### Scenario: Undo of the turn that AI named

- **GIVEN** version 1 is titled "Untitled dashboard", version 2 (`edit`) added a widget and is titled "Revenue overview"
- **WHEN** `POST /revert` with `{ toVersion: 1, undoTurn: true }`
- **THEN** the new version has no widget and the title "Revenue overview"

#### Scenario: undoTurn on a Restore

- **GIVEN** the current version has the reason `save`
- **WHEN** `POST /revert` with `{ toVersion: 1, undoTurn: true }`
- **THEN** the title stays the current one, as for a Restore

#### Scenario: A bad undoTurn

- **WHEN** `POST /revert` with `{ toVersion: 1, undoTurn: "yes" }`
- **THEN** the status is `400` and nothing is written
