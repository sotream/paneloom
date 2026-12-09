## MODIFIED Requirements

### Requirement: Save a new version

`PUT /api/v1/dashboards/:id` with `{ baseVersion, dashboard }` and an optional `layoutRevision` SHALL, when `baseVersion` equals the current version, `layoutRevision` (when given) equals the current layout revision, and the document is valid (as above), store a new version (current plus 1, reason `save`, layout revision 0) and answer `200` with the dashboard view. A different `baseVersion`, or a different `layoutRevision`, is `409` `version_conflict` with the body `{ error, message, currentVersion, currentLayoutRevision }`; invalid documents are `422` `invalid_dashboard`; the check of `baseVersion` and `layoutRevision` happens first. Without `layoutRevision` the layout revision is not checked (an API client written before it), and the app SHALL always send it, so a save of a title cannot put back a layout another editor has just saved. Two concurrent saves with the same `baseVersion` SHALL result in exactly one `200` and one `409`. A version SHALL NOT change after it is stored, with one exception: the layouts of the widgets of the current version, changed by "Save the layout into the current version"; a version that is no longer current never changes.

#### Scenario: Save

- **GIVEN** a dashboard at version 1
- **WHEN** `PUT` is sent with `{ baseVersion: 1, dashboard: D2 }`
- **THEN** the view has `version` `2`, `layoutRevision` `0` and `title` `"Other"`, and `GET /api/v1/dashboards` shows `title` `"Other"`

#### Scenario: Conflict

- **WHEN** `PUT` is sent again with `baseVersion` `1`, and once with `baseVersion` `2` and `layoutRevision` `3` while the layout revision is `0`
- **THEN** both are `409` `version_conflict` with `currentVersion` `2` and `currentLayoutRevision` `0`, and the dashboard is unchanged

#### Scenario: Concurrent saves

- **WHEN** two `PUT` requests with `baseVersion` `2` are sent at the same time
- **THEN** one status is `200` and the other `409`, and the current version is `3`

## ADDED Requirements

### Requirement: Save the layout into the current version

`PUT /api/v1/dashboards/:id/layout` with `{ baseVersion, layoutRevision, layout }` (all required, no other key) SHALL change the layouts of the widgets of the current version in place, add no version, and answer `200` with the dashboard view. `layout` SHALL be an object with exactly the ids of the widgets of the current version (the `Filter` widgets included) as keys, each `{ col, row, w, h }` of integers; a missing or extra id, or another shape, is `400` `invalid_request` with the path. The checks SHALL come in this order: the role (`editor`, `roles` "Saving a layout needs editor"), the dashboard looked up with `edit` (no `use` on the source is needed, because nothing reads the source), the body, then `baseVersion` and `layoutRevision` against the current ones (`409` `version_conflict` `{ error, message, currentVersion, currentLayoutRevision }`), the ids, and then the layout rules of the validator on the document with the new layouts (bounds, sizes, no overlap, the pairing rule, the four rows of a LineChart with several measures), whose issues answer `422` `invalid_dashboard` as a save does. The schema checks of a save SHALL NOT run, so a dashboard whose source has changed can still be arranged. In one transaction the server SHALL update the dashboard row only where `current_version` and `layout_revision` are still the ones sent (adding 1 to `layout_revision` and setting `updated_at`) and replace the `layout` of each widget of that version's document, nothing else of it; when no row matched, nothing is written and the answer is `409` as above, so of two layout saves with the same revision exactly one is `200`. The route SHALL run no query and write no chat message, no version row and no audit entry.

The layout revision SHALL be stored on the dashboard (`dashboards.layout_revision`, `integer NOT NULL DEFAULT 0`, a new migration), set to `0` by every new version (`create`, `generate`, `save`, `edit`, `revert`). The dashboard view (`GET /api/v1/dashboards/:id` and every answer that returns it) SHALL carry `layoutRevision`. A version saved from a model answer (`POST /api/v1/dashboards/:id/chat`, `POST .../widgets/:widgetId/edit`) SHALL be stored only while the layout revision is still the one read when the turn began, so a layout saved while the model works is never lost: such a turn answers as a turn whose version changed (`409` `version_changed` for the chat, `409` `version_conflict` for the edit). A revert SHALL copy the document of `toVersion` as it is now, with the layout last saved into it.

#### Scenario: A layout save

- **GIVEN** a dashboard at version 4, `layoutRevision` 0, with the widgets `a` and `b`
- **WHEN** `PUT .../layout` is sent with `{ baseVersion: 4, layoutRevision: 0, layout: { a: { col: 0, row: 0, w: 6, h: 4 }, b: { col: 6, row: 0, w: 6, h: 4 } } }`
- **THEN** the answer is `200` with `version` 4 and `layoutRevision` 1, `GET .../versions` lists the same versions as before, and `GET .../versions/4` has the new layouts and every other field as before

#### Scenario: Two editors

- **WHEN** two layout saves with `baseVersion` 4 and `layoutRevision` 1 are sent at the same time
- **THEN** one is `200` (revision 2) and the other `409` `version_conflict` with `currentVersion` 4 and `currentLayoutRevision` 2

#### Scenario: A layout save after a new version

- **WHEN** a layout save is sent with `baseVersion` 4 after a chat turn stored version 5
- **THEN** it is `409` with `currentVersion` 5 and `currentLayoutRevision` 0, and version 4 is unchanged

#### Scenario: A save of the document after a layout save

- **WHEN** an editor who still shows `layoutRevision` 0 saves a title with `PUT` `{ baseVersion: 4, layoutRevision: 0, ... }` after another editor's layout save
- **THEN** it is `409` and the other editor's layout stays

#### Scenario: Ids and rules

- **WHEN** a layout save leaves out a widget, adds an unknown id, or puts two widgets on the same cells
- **THEN** the first two are `400` `invalid_request` and the third is `422` `invalid_dashboard` with a `layout_overlap` issue, and nothing is stored

#### Scenario: A layout saved while the model works

- **WHEN** a layout save is stored while a chat turn of the same dashboard waits for the model
- **THEN** the turn stores no version and answers `409` `version_changed`, and the saved layout stays

#### Scenario: Revert brings back a layout

- **GIVEN** version 3 whose layout was saved twice before version 4 was stored
- **WHEN** `POST .../revert` with `{ toVersion: 3 }` is sent
- **THEN** version 5 has the document of version 3 with its last saved layout, and `layoutRevision` 0

#### Scenario: Viewers and access

- **WHEN** a viewer, and an editor with only `view` on a restricted dashboard, send a layout save
- **THEN** the first is `403` `forbidden` before the body is read, the second gets the answer `PUT` gives that editor, and nothing is stored
