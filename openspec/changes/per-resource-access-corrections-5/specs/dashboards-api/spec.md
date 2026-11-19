## MODIFIED Requirements

### Requirement: A dashboard's source can change until it has had a widget

`PUT /api/v1/dashboards/:id` MAY carry a `sourceId` besides `baseVersion`, `dashboard` and `change`. Absent, or equal to the dashboard's source, the save is the ordinary one. A different `sourceId` SHALL be accepted only when all of these hold, checked in this order: `baseVersion` is the current version (`409` `version_conflict`); `sourceId` is a source id (`400` `invalid_request`) of an existing source (`404` `source_not_found`); the document sent has no widget and no version of the dashboard, the current one or an earlier one, holds a widget (otherwise `409` `source_locked`); the document is valid for the new source (`422` `invalid_dashboard`). The new version SHALL be stored, and `dashboards.source_id` updated, in one transaction; the answer is `200` with the dashboard view and the new `sourceId`. In the same transaction a move SHALL delete every message of the dashboard's chat (`dashboard_messages`, which also holds the removal proposals, the only pending suggestions that are stored) and write one audit entry (`audit-log`, "Changes of access are recorded"), so that no text written against the old source stays readable through `GET /dashboards/{id}/chat` and the move, the clear and the entry commit together or not at all. A save with no `sourceId`, or with the dashboard's own, SHALL keep the chat. The versions of the dashboard, with their request and edit texts, are not touched: a move is only possible while no version holds a widget, and those texts are the person's own words, read through `GET /dashboards/{id}/versions` as before. The role needed is the one of `PUT` (`editor`); the application has no per-actor source visibility, so every existing source is one the actor may choose. A version that ever held a widget locks the source because a revert restores an old document without checking it against the source. A dashboard whose widgets were all removed later therefore stays locked. `GET /api/v1/dashboards/:id` SHALL answer `sourceLocked`: `true` when any version of the dashboard has held a widget, by the same helper as the check above, so that a client offers a choice of source only while it is `false`; no other route has the field.

#### Scenario: Change the source of an empty dashboard

- **GIVEN** a dashboard at version 1 with no widget on source A
- **WHEN** `PUT` is sent with `{ baseVersion: 1, dashboard: <the same empty document>, sourceId: B }`
- **THEN** the status is `200`, the view has `version` `2` and `sourceId` B, and `GET /api/v1/dashboards?sourceId=B` lists it and `sourceId=A` does not

#### Scenario: After a widget

- **GIVEN** a dashboard that has had a widget, later removed
- **WHEN** `PUT` is sent with another `sourceId` and an empty document
- **THEN** the status is `409` `source_locked` and the dashboard is unchanged

#### Scenario: Not a source

- **WHEN** `PUT` is sent with `sourceId` "x", and with a well-formed random id
- **THEN** the statuses are `400` `invalid_request` and `404` `source_not_found`

#### Scenario: The same source

- **WHEN** `PUT` is sent with the dashboard's own `sourceId` and a widget in the document
- **THEN** it is an ordinary save and the status is `200`

#### Scenario: The lock is visible

- **GIVEN** a dashboard that had a widget and was saved empty again
- **THEN** `GET` shows `sourceLocked: true`, and `PUT` with another `sourceId` is `409` `source_locked`; a dashboard that never had a widget shows `sourceLocked: false`

#### Scenario: A move clears the chat

- **GIVEN** a dashboard with no widget on source A and a chat of 2 messages, one a removal proposal
- **WHEN** `PUT` moves it to source B
- **THEN** the status is `200`, `GET /dashboards/{id}/chat` has no message, and one `access` audit entry reads "Cleared the chat of dashboard <title> (source changed)"

#### Scenario: Same source keeps the chat

- **WHEN** `PUT` is sent with no `sourceId`, or with the dashboard's own
- **THEN** the chat is as before

#### Scenario: The move and the clear commit together

- **WHEN** the audit entry cannot be written
- **THEN** the move is not stored and the chat is as before
