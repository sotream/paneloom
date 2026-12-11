## MODIFIED Requirements

### Requirement: Versions and revert

`GET /api/v1/dashboards/:id/versions` SHALL answer `200` `{ versions: [{ version, reason, createdAt }...] }`, newest first; `reason` is one of `create`, `generate`, `save`, `edit`, `revert`, `merge`. `GET /api/v1/dashboards/:id/versions/:version` SHALL answer `200` `{ version, reason, createdAt, dashboard }` or `404` `version_not_found`. `POST /api/v1/dashboards/:id/revert` with `{ toVersion }` (an existing version number, no other key) SHALL create a new version whose document equals that of `toVersion`, with the reason `revert`, and answer `200` with the dashboard view; a document that no longer validates against the current schema of the source SHALL still be stored (history is not judged), and the view returned as is. A revert SHALL add no version when the dashboard was just restored from that version and has not changed since: when the current version has the reason `revert`, its `restored_from` is `toVersion`, and its document still equals (deep equality, after `readDocument`, leaving out the title, see "The name" below) the document of `toVersion`. The answer is then `200` with the current dashboard view, and nothing is written: the version number, `updated_at` and the audit stay as they are, and a `change` in the body is validated but not stored. The body, the access level (`edit`) and the `404` are checked first, as for any revert. A save of the layout into the current version (issue 922) changes the document of the current version, so a layout change counts as a change, and a revert after it adds a version. When the current version has the reason `revert` and its document still equals the document of the version it restored, and `toVersion` is another version, the revert SHALL replace it instead of adding to it: in one transaction the current version is deleted and the new revert version is written with the next number, so the dashboard holds one restore row where it would have held two, and a chain of restores does not use the 500-version limit. "The name": the title SHALL be left out of every comparison of documents in this requirement, because a restore does not change the dashboard's name (issue 943, specced separately), so a dashboard renamed after a restore, or whose name differs from the restored version's, is still unchanged. Any other difference counts, the layout included. A current `revert` version whose restored version no longer exists, or whose document differs from it, is not replaced. Every other revert adds a version as before, including the Undo of a turn in the chat panel and "Undo last change" (their `toVersion` is the version before the change, which is never the version the current version restored). The check and the write SHALL be in the same transaction as the write of a revert today, so two requests for the same version at once add at most one version.

#### Scenario: History

- **GIVEN** the scenarios above
- **WHEN** `GET /api/v1/dashboards/<id>/versions` is sent
- **THEN** `versions` is `[{ version: 3, reason: "save", ... }, { version: 2, reason: "save", ... }, { version: 1, reason: "create", ... }]` (the concurrent winner being version 3)

#### Scenario: Revert

- **WHEN** `POST .../revert` is sent with `{ toVersion: 1 }`
- **THEN** the view has `version` `4`, `dashboard` deep-equals `D`, the versions list has a first entry with `reason` `"revert"`, and version 1 is unchanged

#### Scenario: Unknown version

- **WHEN** `GET .../versions/99` and a revert with `{ toVersion: 99 }` are sent
- **THEN** both are `404` `version_not_found`

#### Scenario: The same revert twice

- **GIVEN** version 5 was current, and `POST .../revert` with `{ toVersion: 3 }` made version 6 (reason `revert`, restored from 3)
- **WHEN** `POST .../revert` with `{ toVersion: 3 }` is sent again and the dashboard has not changed
- **THEN** the answer is `200` with the view of version 6, no version is added, and the versions list is as it was

#### Scenario: Two requests at once

- **WHEN** two `POST .../revert` with the same `toVersion` arrive at the same time
- **THEN** both answer `200` and exactly one version is added

#### Scenario: Changed since the restore

- **GIVEN** version 6 restored version 3, then a widget was moved (the layout saved into version 6, no new version)
- **WHEN** `POST .../revert` with `{ toVersion: 3 }` is sent
- **THEN** version 7 is added (reason `revert`, restored from 3), and version 6 stays in the list

#### Scenario: A restore replaces the restore row

- **GIVEN** version 6 (reason `revert`, restored from 3) is current and unchanged
- **WHEN** `POST .../revert` with `{ toVersion: 2 }` is sent
- **THEN** the answer is `200` with version 7 whose `dashboard` equals version 2's, version 6 is gone, and the list has 7 with `restoredFrom` version 2

#### Scenario: A version in between

- **GIVEN** version 6 restored version 3, and a save made version 7
- **WHEN** `POST .../revert` with `{ toVersion: 2 }` is sent
- **THEN** version 8 is added and versions 6 and 7 stay

#### Scenario: A bad request still fails

- **WHEN** the dashboard was just restored from version 3 and `POST .../revert` has `{ toVersion: 3, change: { widgetId: "nope", action: "undo" } }`, or is sent by a holder below `edit`
- **THEN** the answer is `400` `invalid_request`, and `403` as for any revert, not `200`

#### Scenario: A merge version

- **GIVEN** a merge stored version 9 (`merge-undo` of `value-merge-chat`)
- **WHEN** `GET .../versions` is sent
- **THEN** version 9 has `reason` `"merge"` and a document equal to that of version 8

