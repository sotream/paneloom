# dashboard-versions Specification

## Purpose
TBD - created by archiving change edit-tab-settings-and-pins. Update Purpose after archive.

## Requirements

### Requirement: A version records what a person changed

`dashboard_versions` SHALL have a nullable `change` (`jsonb`, migration `0007_version_change.sql`). `PUT /api/v1/dashboards/:id` and `POST /api/v1/dashboards/:id/revert` SHALL accept an optional `change` of the shape `{ widgetId, action, field?, value? }` with `action` one of `edit`, `pin`, `unpin`, `undo`, `field` one of `title`, `polarity`, `sort`, `polarity:<alias>` and `value` a safe text of at most 80 characters, and SHALL reject any other shape, or a `widgetId` that is not in the saved document, with 400 `invalid_request`. The `reason` SHALL stay `save` or `revert`. `GET /api/v1/dashboards/:id/versions` SHALL return, per version, `widgetId` (from `change`, else `widget_id`, else null), `change` and, for an AI edit or generation, `request` cut to 80 characters, and SHALL accept `?widgetId=<id>` to return only the versions of that widget: those with that `widgetId` and the generation version whose document holds it. An upgrade fixture generation SHALL cover the migration. No other endpoint SHALL change.

#### Scenario: A manual save with a change

- **WHEN** the client saves with `change` `{ widgetId: "w1", action: "edit", field: "title", value: "Leads" }`
- **THEN** the new version has reason `save` and that `change`, and the versions list returns it with `widgetId` `w1`

#### Scenario: A bad change

- **WHEN** the body has `action` `"delete"`, an unknown widget id or a `value` of 81 characters
- **THEN** the answer is 400 `invalid_request` and no version is added

#### Scenario: Filtered by widget

- **WHEN** the list is asked with `?widgetId=w1`
- **THEN** it holds the versions that changed `w1` and the generation version that created it, not the versions of other widgets

#### Scenario: Old clients

- **WHEN** a save or revert has no `change`
- **THEN** it behaves as before

### Requirement: Every version records its actor, and the choices route names who pinned a field

`dashboard_versions` SHALL have nullable `actor_id`, `actor_kind` and `actor_label` (migration `0008_version_actor.sql`), filled from the request's actor for every new version (`create`, `generate`, `save`, `edit`, `revert`); versions written before have none. An upgrade fixture generation SHALL cover the migration. `GET /api/v1/dashboards/:id/widgets/:widgetId/choices` SHALL be readable by every role that can read the dashboard and SHALL return `{ pinned: [ { path, by } ] }`, one entry per path in the widget's current `pinned`, in list order, where `by` is `{ you, label }` or `null`. For a path the server SHALL walk the latest 200 versions from the newest, find the oldest version of the unbroken run ending at the current version in which the path is pinned for that widget, and use that version's actor: `you` is true when its `actor_id` equals the caller's actor id, `label` is the stored `actor_label`; `by` is `null` when that version has no actor or the run starts before the versions scanned. The response SHALL NOT contain an actor id, kind, email or any field other than `you` and `label`. An unknown dashboard or widget SHALL be 404.

#### Scenario: Pinned by the caller

- **WHEN** the caller saved the version that added `/props/title` to `pinned`
- **THEN** the entry for `/props/title` is `{ you: true, label: <the caller's label> }`

#### Scenario: Pinned by someone else

- **WHEN** another actor pinned it and the caller asks
- **THEN** `by` is `{ you: false, label: <that actor's label> }`

#### Scenario: A pin that came back

- **WHEN** a path was pinned, unpinned and pinned again
- **THEN** `by` is the actor of the latest pinning version

#### Scenario: No actor

- **WHEN** the pinning version predates the migration
- **THEN** `by` is `null`

#### Scenario: Nothing leaks

- **WHEN** the response is read
- **THEN** it holds no id, no kind and no email, only `path`, `you` and `label`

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

### Requirement: The versions list names the actor of each version

`GET /api/v1/dashboards/:id/versions` SHALL return, per version, `actor`: `{ you, label }` or `null`. `you` SHALL be true when the version's `actor_id` equals the caller's actor id, and `label` SHALL be the stored `actor_label`; `actor` SHALL be `null` when the version has no actor (it was written before migration `0008_version_actor.sql`). The entry SHALL NOT contain an actor id, kind, email or any other actor field. The field SHALL be readable by every role that can read the dashboard (the level `view`), as the versions list is, and SHALL be present with or without `?widgetId`. Nothing else in the list changes.

#### Scenario: The caller's own version

- **WHEN** the caller saved version 3 and asks for the list
- **THEN** the entry of version 3 has `actor` `{ you: true, label: <the caller's label> }`

#### Scenario: Another person's version

- **WHEN** another actor saved version 2 and the caller asks
- **THEN** the entry has `actor` `{ you: false, label: <that actor's label> }`

#### Scenario: A version with no actor

- **WHEN** the version predates the migration
- **THEN** its entry has `actor` `null`

#### Scenario: Nothing leaks

- **WHEN** the list is read
- **THEN** no entry holds an actor id, kind or email, only `you` and `label` inside `actor`

### Requirement: A revert records the version it restored

`dashboard_versions` SHALL have nullable `restored_from` (an integer, the number of the version restored) and `restored_from_at` (a timestamp, the creation time of that version), migration `0019_version_restored.sql`. `POST /api/v1/dashboards/:id/revert` SHALL write both with the new version, in the same insert, from the version named by `toVersion`; no other write SHALL set them. `GET /api/v1/dashboards/:id/versions` SHALL return `restoredFrom`: `{ version, createdAt }` for a version that has them and `null` for every other, including a `revert` version written before the migration. The time SHALL be copied when the revert is written, so it stays when the restored version is deleted by "A dashboard keeps its newest 500 versions". Every `revert` version records it, whoever asked for it (the Restore button of Version history and the chat's Undo of a turn); a widget's Undo is a `save` with a `change` of `action` `undo` and has no `restoredFrom`. The body of the revert and every other route SHALL stay as they are. An upgrade fixture generation SHALL cover the migration.

#### Scenario: A revert

- **WHEN** `POST .../revert` is sent with `{ toVersion: 1 }` and version 1 was created at 2026-11-15T14:02:00Z
- **THEN** the new version has the reason `revert`, and the list returns for it `restoredFrom` `{ version: 1, createdAt: "2026-11-15T14:02:00.000Z" }`

#### Scenario: Other versions

- **WHEN** the list is read
- **THEN** the versions that are not a revert, and a revert written before the migration, have `restoredFrom` `null`

#### Scenario: A widget's Undo

- **WHEN** a widget's Undo is saved (`PUT` with the `change` `{ widgetId: "w1", action: "undo" }`)
- **THEN** the version has the reason `save`, and the list returns it with that `change` and `restoredFrom` `null`

#### Scenario: The restored version is gone

- **GIVEN** a revert to version 1, and 500 later versions that deleted version 1
- **WHEN** the list is read
- **THEN** the revert's `restoredFrom` still holds `version: 1` and its `createdAt`

#### Scenario: Old clients

- **WHEN** a client sends the revert as before, or ignores the new fields
- **THEN** it behaves as before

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
