## ADDED Requirements

### Requirement: A source change keeps the conversation

`POST /api/v1/dashboards/{id}/source` SHALL take `{ baseVersion, sourceId }` and move the dashboard to another source without saving a version. The role needed is `editor` (a row in the permission table of `roles`); the dashboard level needed is `edit`, and `use` is needed on the source the dashboard leaves and on the source it goes to, so that a person can only choose a source they can read (`resource-access`, "The route table is complete": the route SHALL have its row in the table of needs). Checks, in this order: the body (`400` `invalid_request`: `baseVersion` a positive integer, `sourceId` a source id); the dashboard and the sources through the access lookups (`404` `dashboard_not_found`, `404` `source_not_found`); `baseVersion` is the current version (`409` `version_conflict`); the dashboard has never held a widget in any version, by the helper of `sourceLocked` (otherwise `409` `source_locked`). A `sourceId` equal to the dashboard's own, after these checks, SHALL change nothing and answer `200`.

On success, in one transaction, the route SHALL:

- set `dashboards.source_id` to the new source, and restrict the dashboard when the new source is `restricted` (as "A restricted source is not exposed through a dashboard" says for a move); the dashboard's `current_version`, its versions and its `updatedAt` SHALL NOT change, and the dashboard SHALL gain no version;
- when the source the dashboard leaves is `open`: keep every message of the chat and record the cut, `dashboards.chat_from_seq` (a new nullable column, migration `0026_chat_cut.sql`, no value for a dashboard that never changed its source) set to the highest `seq` of the dashboard's messages, or `0` when there is none; "The model sees only the messages after a source change" of `chat-panel` reads it;
- when the source the dashboard leaves is `restricted`: delete every message of the chat (the removal proposals included), clear `chat_from_seq` (the chat is deleted as the move of `PUT` does it), exactly as the move of `PUT` does ("A dashboard's source can change until it has had a widget"), so that no text written against a source the readers of the dashboard may not read stays readable through `GET /dashboards/{id}/chat`;
- write one `access` audit entry (`audit-log`, "Changes of access are recorded"; the owner decided on 7 Dec that the change is recorded in Activity): "Changed the source of dashboard <title>" when the chat is kept, "Cleared the chat of dashboard <title> (source changed)" when it is cleared.

The answer is `200` with the dashboard view (`sourceId` the new source) and `chatCleared`, a boolean. `GET /dashboards/{id}/chat` SHALL return the kept messages as before and SHALL NOT mark the change; the cut lives only in the history the route sends to the model. The `PUT` move of the start screen ("A dashboard's source can change until it has had a widget") SHALL stay as it is: it stores a version and always clears the chat.

#### Scenario: A move that keeps the chat

- **GIVEN** a dashboard that never had a widget, version 1, on the open source A, with a chat of 4 messages, and an editor with `use` on A and B
- **WHEN** `POST /dashboards/{id}/source` is sent with `{ baseVersion: 1, sourceId: B }`
- **THEN** the answer is `200` with `sourceId` B and `chatCleared: false`, `version` is still `1`, `GET /dashboards/{id}/versions` lists no new version, `GET /dashboards/{id}/chat` returns the 4 messages unchanged, and one `access` audit entry reads "Changed the source of dashboard <title>"

#### Scenario: A restricted old source clears the chat

- **GIVEN** the same dashboard on a restricted source A
- **WHEN** the editor, who has `use` on A and B, moves it to B
- **THEN** the answer has `chatCleared: true`, `GET .../chat` has no message, and the audit entry reads "Cleared the chat of dashboard <title> (source changed)"

#### Scenario: A source the caller cannot use

- **WHEN** the caller has no `use` on B, or none on A
- **THEN** the answer is `404` `source_not_found` and nothing changes

#### Scenario: After a widget

- **GIVEN** a dashboard that has had a widget, later removed
- **WHEN** the route is called with another source
- **THEN** the answer is `409` `source_locked` and nothing changes

#### Scenario: A stale version

- **WHEN** `baseVersion` is not the current version
- **THEN** the answer is `409` `version_conflict` with `currentVersion`

#### Scenario: The same source

- **WHEN** `sourceId` is the dashboard's own
- **THEN** the answer is `200`, the chat, `chat_from_seq` and the audit log are as before

#### Scenario: A viewer

- **WHEN** a `viewer`, or a person with `view` on the dashboard, calls the route
- **THEN** the answer is `403` `forbidden`, as for `PUT`

#### Scenario: A move onto a restricted source

- **GIVEN** an open dashboard that never held a widget
- **WHEN** an editor with `use` on both sources moves it to a restricted source with this route
- **THEN** the dashboard is restricted afterwards, in the same transaction
