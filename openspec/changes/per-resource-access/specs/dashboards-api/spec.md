## ADDED Requirements

### Requirement: Dashboards routes follow the access of the caller

This requirement extends "Create and read", "Save a new version" and "Run a widget" of the living `dashboards-api` with `resource-access`. Every dashboard route that has an id SHALL look the dashboard up through the access lookup: the levels are `view` for `GET /dashboards/{id}`, `/versions`, `/versions/{version}`, `/widgets/{widgetId}/run`, `/export`, `/copy` and `/choices`; `view` and `use` on the source for `/chat` (GET); `edit` and `use` on the source for `PUT`, `/widgets/{widgetId}/edit` and `/chat` (POST); `edit` only for `DELETE` and `/revert` (neither reads a source); a missing `use` is `404` `source_not_found`; `manage` for the grants and access routes. `GET /dashboards` SHALL list only visible dashboards and each row SHALL carry `restricted` (boolean). `GET /dashboards/{id}` SHALL carry `access: { mode: "open" | "restricted", level: "view" | "edit" | "manage" }`, the caller's own level, and no list of grants. `POST /dashboards` SHALL need `use` on the source of the body and SHALL set `owner_id` to the actor; `PUT` with a different `sourceId` SHALL need `use` on both sources. `GET /dashboards/{id}/grants` SHALL return `{ mode, grants: [{ id, principal: { kind, id, label }, level, createdAt, createdBy: { label } }] }`; `POST` takes `{ principal: { kind, id }, level }` (`kind` `user`, `group` or `token`; `level` `view`, `edit` or `manage`), answers `201`, or `200` when it changed an existing grant; `DELETE .../grants/{grantId}` answers `204`; `PATCH .../access` takes `{ mode }` and answers the new view. A grantId of another dashboard SHALL be `404` `grant_not_found`.

#### Scenario: The view carries the caller's level

- **GIVEN** a restricted dashboard with a `view` grant for an editor
- **WHEN** the editor calls `GET /dashboards/{id}`
- **THEN** `access` is `{ "mode": "restricted", "level": "view" }`

#### Scenario: Grants of another dashboard

- **WHEN** a manager of dashboard A calls `DELETE /dashboards/{A}/grants/{id of a grant of B}`
- **THEN** the answer is `404` `grant_not_found` and B's grant remains

#### Scenario: A restricted dashboard is not in a list

- **WHEN** an editor with no grant lists dashboards, with and without `sourceId`
- **THEN** the dashboard is absent, and each row of the visible ones has `restricted`

#### Scenario: A malformed grant

- **WHEN** `POST /dashboards/{id}/grants` has an unknown key, a `kind` of `team` or a `level` of `use`
- **THEN** the answer is `400` and nothing is stored
