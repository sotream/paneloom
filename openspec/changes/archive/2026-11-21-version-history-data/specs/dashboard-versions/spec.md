## ADDED Requirements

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
