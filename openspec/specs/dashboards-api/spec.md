# dashboards-api Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Create and read

`POST /api/v1/dashboards` with `{ sourceId, dashboard }` (both required, no other key) SHALL validate `dashboard` with `validateDashboard` against the live schema of the source (introspected, source key from the source) and, if it is valid, store it as version 1 with the reason `create` and answer `201` with the dashboard view. Invalid documents answer `422` `invalid_dashboard` with `issues` as given by the validator (at most 50). An unknown source is `404` `source_not_found`, an invalid body `400` `invalid_request`. The stored `title` is the document's. `GET /api/v1/dashboards` SHALL answer `200` `{ dashboards: [{ id, sourceId, title, version, updatedAt }...] }` ordered by `updatedAt` descending then `id`; `GET /api/v1/dashboards/:id` the dashboard view or `404` `dashboard_not_found`.

#### Scenario: Create

- **WHEN** `POST /api/v1/dashboards` is sent with `{ sourceId: SRC, dashboard: D }`
- **THEN** the status is `201`, `version` is `1`, `dashboard` deep-equals `D`, and `GET /api/v1/dashboards/<id>` returns the same view

#### Scenario: Invalid dashboard

- **WHEN** the same call is sent with `D` whose `/widgets/1/query/dimensions/0/field` is `"createdat"`
- **THEN** the status is `422` `invalid_dashboard` and `issues` contains `{ code: "unknown_column", path: "/widgets/1/query/dimensions/0/field" }`

#### Scenario: Unknown source and bad body

- **WHEN** a create is sent with a well-formed random `sourceId`, and one with a body `{ sourceId: SRC }`
- **THEN** the statuses are `404` `source_not_found` and `400` `invalid_request`

### Requirement: Save a new version

`PUT /api/v1/dashboards/:id` with `{ baseVersion, dashboard }` SHALL, when `baseVersion` equals the current version and the document is valid (as above), store a new version (current plus 1, reason `save`) and answer `200` with the dashboard view. A different `baseVersion` is `409` `version_conflict` with the body `{ error, message, currentVersion }`; invalid documents are `422` `invalid_dashboard`; the check of `baseVersion` happens first. Two concurrent saves with the same `baseVersion` SHALL result in exactly one `200` and one `409`. Versions are immutable.

#### Scenario: Save

- **GIVEN** a dashboard at version 1
- **WHEN** `PUT` is sent with `{ baseVersion: 1, dashboard: D2 }`
- **THEN** the view has `version` `2` and `title` `"Other"`, and `GET /api/v1/dashboards` shows `title` `"Other"`

#### Scenario: Conflict

- **WHEN** `PUT` is sent again with `baseVersion` `1`
- **THEN** the status is `409` `version_conflict` with `currentVersion` `2`, and the dashboard is unchanged

#### Scenario: Concurrent saves

- **WHEN** two `PUT` requests with `baseVersion` `2` are sent at the same time
- **THEN** one status is `200` and the other `409`, and the current version is `3`

### Requirement: Versions and revert

`GET /api/v1/dashboards/:id/versions` SHALL answer `200` `{ versions: [{ version, reason, createdAt }...] }`, newest first; `reason` is one of `create`, `generate`, `save`, `edit`, `revert`. `GET /api/v1/dashboards/:id/versions/:version` SHALL answer `200` `{ version, reason, createdAt, dashboard }` or `404` `version_not_found`. `POST /api/v1/dashboards/:id/revert` with `{ toVersion }` (an existing version number, no other key) SHALL create a new version whose document equals that of `toVersion`, with the reason `revert`, and answer `200` with the dashboard view; a document that no longer validates against the current schema of the source SHALL still be stored (history is not judged), and the view returned as is.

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

### Requirement: Delete

`DELETE /api/v1/dashboards/:id` SHALL remove the dashboard, all its versions, and answer `204`; the audit entries that refer to it stay (see `audit-log`) with `dashboardId` kept. The deletion SHALL write one audit entry of kind `delete`, status `ok`, with the actor, the source id, the dashboard id and the text "Deleted dashboard <title>", in the same transaction as the deletion (so neither happens alone); a request that finds no dashboard writes nothing. An unknown id is `404` `dashboard_not_found`.

#### Scenario: Audit of a delete

- **WHEN** an editor deletes a dashboard
- **THEN** `GET /api/v1/runs?kind=delete` (admin) lists one entry with the dashboard id, the text "Deleted dashboard <title>" and the editor as actor

#### Scenario: Delete

- **WHEN** a dashboard is deleted and fetched
- **THEN** the delete is `204`, the fetch `404`, and `GET .../versions` is `404` `dashboard_not_found`

### Requirement: Run a widget

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` (no body needed) SHALL compile the widget's `query` with the adapter of its source against the live schema, execute it read-only with the limits `QUERY_TIMEOUT` seconds and `QUERY_MAX_ROWS` rows, and answer `200` `{ widgetId, columns, rows, rowCount, truncated, durationMs, sql, params }`: the fields of the group 3 `QueryResult`, and the compiled `sql` and `params` that were executed (the same text and values, so the user can read the query behind a number). Answers: `404` `dashboard_not_found` or `widget_not_found`; `422` `query_rejected` when compiling fails (the message carries the `DataError` code); `504` `query_timeout` when the time limit hits; `502` `source_unreachable`; when the client has gone nothing is answered. The request closing before the end SHALL cancel the running query on the source. The executed SQL SHALL be a single `SELECT` on a connection that is read-only.

#### Scenario: KPI

- **GIVEN** a dashboard of `D` and the `leads` table loaded with the suite's rows
- **WHEN** `POST .../widgets/leads-total/run` is sent
- **THEN** the status is `200`, `rows` has one row whose single measure equals the number of rows in `leads`, `truncated` is `false`, `sql` starts with `SELECT`, and `params` is an array

#### Scenario: SQL is the executed SQL

- **WHEN** the same widget is run, and `sql` and `params` of the answer are executed by the suite on its own connection
- **THEN** the result equals `rows`

#### Scenario: Row cap

- **GIVEN** a service with `QUERY_MAX_ROWS=3` and a table widget over more than 3 rows
- **WHEN** it is run
- **THEN** `rows` has 3 entries, `rowCount` is `3` and `truncated` is `true`

#### Scenario: Timeout

- **GIVEN** a service with `QUERY_TIMEOUT=1` and a widget whose query takes longer than 1 second on the source (a table with a slow view)
- **WHEN** it is run
- **THEN** the status is `504` `query_timeout` within 3 seconds and no query of the service is left running on the source a second later

#### Scenario: Cancel

- **WHEN** a slow run is started on a real socket and the socket is destroyed after 200 ms
- **THEN** within 2 seconds no query of the service is left running on the source

#### Scenario: Unknown widget

- **WHEN** `.../widgets/nope/run` is sent
- **THEN** the status is `404` `widget_not_found`

#### Scenario: Read-only

- **GIVEN** a source registered with a role that can write
- **WHEN** a widget of that source is run
- **THEN** the data in the source is unchanged afterwards, and a statement that tries to write, run by the suite through the same adapter, fails

### Requirement: A save is checked without the hidden columns

`POST /api/v1/dashboards` and `PUT /api/v1/dashboards/:id` SHALL check the document against the live schema with the Settings list of hidden columns and the default redaction pattern applied, so that a hidden column is an `unknown_column` in `422` `invalid_dashboard`, as it is for the model. A dashboard that already holds such a widget cannot be saved again until the widget is changed or the column is shown; it can still be read, and its run is refused (see `widget-run`).

#### Scenario: A hand save over a hidden column

- **WHEN** a client posts a dashboard with a DataTable over a column that Settings hide
- **THEN** the status is `422` `invalid_dashboard` and `issues` contains `unknown_column` for that field

### Requirement: A widget run has a hard maximum

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL answer no later than `QUERY_TIMEOUT` plus 20 seconds after the source part starts, whatever the source does: at that time the run SHALL be aborted and answered `504` `query_timeout`, with an audit entry `timeout`. The limit covers the introspection, the connection, the main query and the extras.

#### Scenario: A source that stops answering during the whole run

- **GIVEN** `QUERY_TIMEOUT` 1 and a source that stops answering once the run starts
- **WHEN** the run is requested
- **THEN** the answer is `504` `query_timeout` after more than 15 s and less than 30 s, and an audit entry of status `timeout` is written

#### Scenario: A query that is never answered

- **GIVEN** `QUERY_TIMEOUT` 1 and a source that stops answering when the main query is sent
- **WHEN** the run is requested
- **THEN** the answer is `504` `query_timeout` in less than 12 s
