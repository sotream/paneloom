## ADDED Requirements

### Requirement: Undo the last change with the restore rules

"Undo last change" SHALL keep calling `POST /api/v1/dashboards/<id>/revert` with `{ toVersion: <the version before the edit> }` and SHALL work under the rules of "Versions and revert" in `dashboards-api`: the edit is the current version and is not a `revert`, so Undo adds a `revert` version as before; a repeated request for the same version adds nothing and answers `200` with the current dashboard, and the toolbar shows "Change undone." and removes the button once.

#### Scenario: Undo after an edit

- **GIVEN** the current version 5 is an edit
- **WHEN** the user presses "Undo last change" and the request is repeated
- **THEN** version 6 is added once (reason `revert`, restored from 4), both answers are `200`, and "Change undone." shows once
