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

### Requirement: Delete

`DELETE /api/v1/dashboards/:id` SHALL remove the dashboard, all its versions, and answer `204`; the audit entries that refer to it stay (see `audit-log`) with `dashboardId` kept. The deletion SHALL write one audit entry of kind `delete`, status `ok`, with the actor, the source id, the dashboard id and the text "Deleted dashboard <title>", in the same transaction as the deletion (so neither happens alone); a request that finds no dashboard writes nothing. An unknown id is `404` `dashboard_not_found`.

#### Scenario: Audit of a delete

- **WHEN** an editor deletes a dashboard
- **THEN** `GET /api/v1/runs?kind=delete` (admin) lists one entry with the dashboard id, the text "Deleted dashboard <title>" and the editor as actor

#### Scenario: Delete

- **WHEN** a dashboard is deleted and fetched
- **THEN** the delete is `204`, the fetch `404`, and `GET .../versions` is `404` `dashboard_not_found`

### Requirement: Run a widget

`POST /api/v1/dashboards/:id/widgets/:widgetId/run` (no body needed) SHALL compile the widget's `query` with the adapter of its source against the live schema, execute it read-only with the limits `QUERY_TIMEOUT` seconds and `QUERY_MAX_ROWS` rows, and answer `200` `{ widgetId, columns, rows, rowCount, truncated, durationMs, sql, params }`: the fields of the group 3 `QueryResult`, and the compiled `sql` and `params` that were executed (the same text and values, so the user can read the query behind a number). Answers: `404` `dashboard_not_found` or `widget_not_found`; `422` `query_rejected` when compiling fails (the message carries the `DataError` code); `504` `query_timeout` when the time limit hits; `502` `source_unreachable`; `502` `source_error` when the source fails on the schema read for another reason than a connection or the time limit (the schema read of a run maps as “Schema read failures” of `sources-api` says; `504` `query_timeout` covers its time limit too); when the client has gone nothing is answered. The request closing before the end SHALL cancel the running query on the source. The executed SQL SHALL be a single `SELECT` on a connection that is read-only.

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

`POST /api/v1/dashboards` and `PUT /api/v1/dashboards/:id` SHALL check the document against the live schema without the columns hidden by Settings or the default redaction pattern, so a hidden column is `unknown_column` in `422` `invalid_dashboard`. On `PUT`, a widget equal, `layout` aside, to the one with its id in the current version SHALL NOT be refused for a schema issue. All else SHALL be checked. A run of a broken widget stays refused (`widget-run`).

#### Scenario: A hand save over a hidden column

- **WHEN** a client posts a dashboard with a DataTable over a column that Settings hide
- **THEN** the status is `422` `invalid_dashboard` and `issues` contains `unknown_column` for that field

#### Scenario: Removing one of two broken widgets

- **GIVEN** a stored dashboard with two widgets whose column is gone and one healthy widget
- **WHEN** a `PUT` removes one broken widget, or the healthy one, and leaves the others as they are
- **THEN** the status is `200` and a new version is stored

#### Scenario: A changed broken widget

- **WHEN** a `PUT` changes the title of a broken widget and leaves its query
- **THEN** the status is `422` `invalid_dashboard` and `issues` points at that widget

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

### Requirement: A run is refused when it is too expensive

The run route `POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL pass the cost guard to `execute` for the widget's query and for each of its extra aggregates (`runExtras`), with `maxCost` from `QUERY_MAX_COST`, `maxRows` from `QUERY_MAX_ESTIMATED_ROWS` and `explainTimeoutMs` from `EXPLAIN_TIMEOUT`, in the same source call and read-only session as the query. This holds for every widget, a Filter's value-list run and a date-range Filter's aggregate included. When `execute` rejects the widget's own query with `too_expensive`, the route SHALL answer `422` `{ "error": "query_too_expensive", "message": <sentence>, "reason": "rows" | "cost", "estimated": <integer>, "limit": <integer> }` and SHALL send no other query to the source. The `message` SHALL be exactly "This query is expected to sort or group about <N> rows. The limit is <L>. Narrow the period or add a filter." for `rows` and "This query is expected to be very heavy for the data source (estimated cost about <N>; the limit is <L>). Narrow the period or add a filter." for `cost`, with `<N>` and `<L>` written as an integer below 1 000, else with a unit ("850 thousand", "1.2 million", "12 million", "1.5 billion", at most two significant digits after rounding down to the unit). The answer SHALL NOT hold the plan, a node type, a table or index name, the SQL, or any value. The refusal writes one audit entry of kind `run` and status `refused` (see `audit-log`), counts `paneloom_query_guard_total{result="refused"}`, and the run's slots are released. The refusal is deterministic for the same statistics, limits, widget and filters; it is not retried by the server.

A refused extra aggregate SHALL be skipped like any other failed extra: the run answers `200` without that fact, and `paneloom_query_guard_total{result="refused_extra"}` counts it. The estimate is not cached: every run asks again. The check sits inside the run deadline (`QUERY_TIMEOUT` plus 20 seconds), which is unchanged. An estimate that times out ends the run as `504` `query_timeout` (audit `timeout`); an estimate that cannot be read does not fail the run (the query runs; `paneloom_query_guard_total{result="unavailable"}` counts it and the log says `cost guard unavailable` at most once a minute per source, without SQL). With `QUERY_MAX_COST` and `QUERY_MAX_ESTIMATED_ROWS` both `0` no `EXPLAIN` is sent. A guarded run that passes answers exactly as before.

#### Scenario: A heavy sorted table

- **GIVEN** a source table of 200 000 analysed rows, `QUERY_MAX_COST=1000`, and a DataTable over it ordered by an unindexed column with `limit` 100
- **WHEN** the widget is run
- **THEN** the status is `422`, `error` is `query_too_expensive`, `reason` is `cost`, `estimated` is above 1000, `limit` is `1000`, `message` matches the cost sentence, the source received no `DECLARE` and no extra query, and the body holds neither the table name nor the word `Seq Scan`

#### Scenario: Rows

- **GIVEN** the same widget and `QUERY_MAX_COST=0`, `QUERY_MAX_ESTIMATED_ROWS=100000`
- **WHEN** it is run
- **THEN** the answer is `422` with `reason` `rows`, `limit` `100000`, and the message "This query is expected to sort or group about 200 thousand rows. The limit is 100 thousand. Narrow the period or add a filter."

#### Scenario: A narrower filter passes

- **GIVEN** the refused widget, and a dashboard date-range filter that selects 1 000 of the rows through an index
- **WHEN** it is run with the filter
- **THEN** the answer is `200` with the rows

#### Scenario: A limit makes a cheap plan

- **GIVEN** a DataTable over the same table with `limit` 100 and no `orderBy`, and the limits of the first scenario
- **WHEN** it is run
- **THEN** the answer is `200`

#### Scenario: A Filter's list

- **GIVEN** a Filter widget over a column of the 200 000-row table whose distinct values need a sort of all rows, and `QUERY_MAX_ESTIMATED_ROWS=100000`
- **WHEN** it is run
- **THEN** the answer is `422` `query_too_expensive`

#### Scenario: A refused extra

- **GIVEN** a widget whose own query passes and whose data-bounds extra (an unindexed date column, no filter) is over `QUERY_MAX_COST`
- **WHEN** it is run
- **THEN** the answer is `200` with no `dataBounds`, the audit entry is `ok`, and `paneloom_query_guard_total{result="refused_extra"}` is 1

#### Scenario: Off

- **GIVEN** `QUERY_MAX_COST=0` and `QUERY_MAX_ESTIMATED_ROWS=0`
- **WHEN** a run is made on a source that records its statements
- **THEN** no `EXPLAIN` statement was sent and the answer is as before the change

#### Scenario: The estimate times out

- **GIVEN** a lock that blocks planning and `EXPLAIN_TIMEOUT=1`
- **WHEN** a widget is run
- **THEN** the answer is `504` `query_timeout` within `QUERY_TIMEOUT` plus 20 seconds, the audit entry is `timeout`, and the slot is released

#### Scenario: An unreadable estimate opens

- **GIVEN** a source whose `EXPLAIN` fails with an unexpected SQLSTATE
- **WHEN** a widget is run twice within a minute
- **THEN** both answer `200`, `paneloom_query_guard_total{result="unavailable"}` is 2, and the log has one line `cost guard unavailable`, with no SQL

#### Scenario: Viewers see it too

- **WHEN** a `viewer` runs the refused widget
- **THEN** the answer is the same `422`

#### Scenario: A CSV source

- **GIVEN** a CSV source of 1 000 000 rows and the default limits
- **WHEN** its heaviest widget is run
- **THEN** the answer is `200`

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

### Requirement: The dashboard and version lists are paged

`GET /api/v1/dashboards` and `GET /api/v1/dashboards/:id/versions` SHALL take `limit` (an integer from 1 to 200, default 200) and `offset` (an integer from 0, default 0), keep their order, and answer at most `limit` rows after the first `offset`, with `next` in the body: the `offset` of the next page, or `null` on the last. A `limit` or `offset` that is not such an integer SHALL be `400` `invalid_request` with the issue at `/limit` or `/offset`.

#### Scenario: Pages

- **GIVEN** three dashboards
- **WHEN** `GET /api/v1/dashboards?limit=2` is sent, then `?limit=2&offset=2`
- **THEN** the pages have 2 and 1 dashboards, the first `next` is `2` and the second `null`, and together they are the unpaged list in its order

#### Scenario: A bad limit

- **WHEN** `GET /api/v1/dashboards?limit=0`, `?limit=201` and `?offset=-1` are sent
- **THEN** each answer is `400` `invalid_request`

### Requirement: Deleting a dashboard deletes its alerts and reports

`DELETE /api/v1/dashboards/{id}` SHALL, in the same transaction as the dashboard's deletion, delete the dashboard's alerts and reports with their runs and pending deliveries, and its audit entry of kind `delete` SHALL read "Deleted dashboard <title>" followed by ", and <n> alerts and reports" when `n` is above 0. A pending delivery of a deleted job that is already being sent MAY complete (at-least-once); none is started after the deletion.

#### Scenario: A dashboard with jobs

- **GIVEN** a dashboard with two alerts and one report
- **WHEN** it is deleted
- **THEN** the answer is `204`, the three jobs are gone, and the `delete` entry reads "Deleted dashboard <title>, and 3 alerts and reports"

### Requirement: Runs, copies and document checks use the relations of the source

This requirement extends "Run a widget", "Create and read" and "Save a new version" of the living `dashboards-api`. When `QUERY_MAX_JOINS` is above 0, every path that introspects a source in order to validate or compile a query (the run route and the export route, the copy route, a dashboard create and save through `checkDocument`, generation, edit and chat) SHALL ask for `relations: true`, and SHALL pass `schema.relations` to the validator (through `toSourceSchema`) and to `compile` (through the schema) so that the two see the same relations of one introspection. When `QUERY_MAX_JOINS` is 0 they SHALL ask for none, and a spec with `joins` SHALL be `join_disabled`. A stored widget whose relation no longer exists (the constraint was dropped, a key column was hidden since) SHALL fail to run as `422 query_rejected` with the existing fixed message, whose only variable part is the fixed word of the code (`The query was rejected (join_no_relation).`), and no key, constraint or table name; no other word about a relation appears; a save that adds or changes such a widget SHALL be `422 invalid_dashboard` with the issues of `dashboard-validation`; an unchanged one does not refuse a save ("A save is checked without the hidden columns"), and the same holds for `join_disabled`. The schema of one run SHALL be read once, so that the compile, the extras and the hints of that run use one snapshot.

The hidden-column checks of a run SHALL use the real table of each reference (`query-joins`): a hidden column of a joined table is `column_hidden` (surfaced as `422 query_rejected`), the date-range Filter's and the comparison's columns are tested against the base table, and the extras copy the joins (`query-joins`, "Every place that matches a field by name knows its table"). The dashboard filters match by the widget's base table only. The Copy for AI schema lines SHALL NOT list a relation.

#### Scenario: A joined widget runs

- **GIVEN** a source with `orders`, `customers` and the foreign key, and a saved widget "revenue by region" with a join
- **WHEN** it is run
- **THEN** the answer is `200` with the grouped rows, `sql` has the `LEFT JOIN`, and the introspection of the run asked for relations once

#### Scenario: A dropped foreign key

- **GIVEN** the saved widget and the constraint dropped in the source
- **WHEN** the widget is run
- **THEN** the answer is `422 query_rejected` with the fixed message `The query was rejected (join_no_relation).`, no key, constraint or table name, and the other widgets of the dashboard still run

#### Scenario: A hidden key since the widget was saved

- **GIVEN** `orders.customer_id` is added to Settings `redactColumns` after the save
- **WHEN** the widget is run, and when the dashboard is saved again with that widget changed
- **THEN** the run is `422 query_rejected` and the save is `422 invalid_dashboard` with `join_no_relation`, and neither answer, log nor audit row names `customer_id`

#### Scenario: Joins off

- **GIVEN** `QUERY_MAX_JOINS=0`
- **WHEN** a widget with a join is run, or saved new or changed
- **THEN** the run is `422 query_rejected` and the save is `422 invalid_dashboard` with `join_disabled`, and the introspection asked for no relations

#### Scenario: A hidden column of a joined table

- **GIVEN** `customers.tax_id` hidden and a saved widget that groups by it
- **WHEN** it is run
- **THEN** the answer is `422 query_rejected`, the source received no statement, and the body does not contain `tax_id`

#### Scenario: Extras read the right column

- **GIVEN** `orders.created_at` and `customers.created_at`, a KpiCard measuring `customers.created_at` through a join, and a date-range dashboard filter on `created_at`
- **WHEN** the widget is run with the range
- **THEN** the filter condition is on `orders.created_at` only and the comparison's statements read `customers.created_at` with the join

#### Scenario: Copy for AI

- **WHEN** the copy route is called for a joined widget
- **THEN** `sql` has the join, the "What it shows" lines have the Joins line, and the schema lines list tables and columns without any relation or key column, and no hidden column

#### Scenario: Old widgets are untouched

- **WHEN** the existing run, copy, export and save tests run
- **THEN** they pass unchanged and the statements the source receives are the same

### Requirement: Dashboards routes follow the access of the caller

This requirement extends "Create and read", "Save a new version" and "Run a widget" of the living `dashboards-api` with `resource-access`. Every dashboard route that has an id SHALL look the dashboard up through the access lookup: the levels are `view` for `GET /dashboards/{id}`, `/versions`, `/versions/{version}`, `/widgets/{widgetId}/run`, `/export`, `/copy` and `/choices`; `view` and `use` on the source for `/chat` (GET); `edit` and `use` on the source for `PUT`, `/widgets/{widgetId}/edit` and `/chat` (POST); `edit` only for `DELETE` and `/revert` (neither reads a source); a missing `use` is `404` `source_not_found`; `manage` for the grants and access routes. `GET /dashboards` SHALL list only visible dashboards and each row SHALL carry `restricted` (boolean) and `level` (`view`, `edit` or `manage`), the caller's own level on that dashboard exactly as `access.level` of `GET /dashboards/{id}` (the role ceilings and an open dashboard included: a `viewer` on an open dashboard has `view`), never the grants and never a group; paging and the visible rows are unchanged. `GET /dashboards/{id}` SHALL carry `access: { mode: "open" | "restricted", level: "view" | "edit" | "manage" }`, the caller's own level, and no list of grants. `POST /dashboards` SHALL need `use` on the source of the body and SHALL set `owner_id` to the actor; `PUT` with a different `sourceId` SHALL need `use` on both sources. `GET /dashboards/{id}/grants` SHALL return `{ mode, grants: [{ id, principal: { kind, id, label }, level, createdAt, createdBy: { label } }] }`; `POST` takes `{ principal: { kind, id }, level }` (`kind` `user`, `group` or `token`; `level` `view`, `edit` or `manage`), answers `201`, or `200` when it changed an existing grant; `DELETE .../grants/{grantId}` answers `204`; `PATCH .../access` takes `{ mode }` and answers the new view. A grantId of another dashboard SHALL be `404` `grant_not_found`.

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

#### Scenario: A list row carries the caller's level

- **GIVEN** an editor with an `edit` grant on a restricted dashboard and a viewer with a `manage` grant on it
- **WHEN** each lists dashboards
- **THEN** the row of that dashboard has `level` `edit` for the editor and `view` for the viewer, the same as `access.level` of `GET /dashboards/{id}`, and no grants

### Requirement: A removal records the version that applied it

`PUT /api/v1/dashboards/:id` MAY carry `appliesMessageId`, the id of a `propose_remove` message of that dashboard's conversation. When it is present and the save succeeds, the server SHALL store the new version number as the `version` of that message, in the same transaction, and `GET /api/v1/dashboards/{id}/chat` SHALL return it as it does for an answer with changes. Without it the save is the ordinary one.

#### Scenario: A removal applied

- **WHEN** `PUT` carries `appliesMessageId` of a `propose_remove` message and `baseVersion` 7, and succeeds
- **THEN** the new version is 8, and `GET` of the chat returns the message with `version` 8

### Requirement: A bad appliesMessageId is refused

An `appliesMessageId` of a message that does not exist on the dashboard, that is not a `propose_remove` message, or that already has a `version` SHALL be `400` `invalid_request` and store nothing. A save that fails (`409` `version_conflict`, `422`) SHALL leave the message unchanged.

#### Scenario: Not a proposal

- **WHEN** `appliesMessageId` names a message of outcome `changes`, or one that already has a `version`
- **THEN** the answer is `400` `invalid_request` and no version is stored

#### Scenario: A conflict

- **WHEN** the save answers `409` `version_conflict`
- **THEN** the message still has no `version`

### Requirement: A list row carries its widgets' titles

Each item of `layout` in a row of `GET /api/v1/dashboards` SHALL carry `title`, the widget's own name: its `title` prop when it is a non-empty string, else, for a `Filter`, its `label`, and the key SHALL be absent when the widget has neither (the type name and the id are never a title). The rows SHALL still be only the dashboards the caller may view, in the same order, and `limit`, `offset` and `next` SHALL be unchanged. The titles are read from the stored version the row already reads; no new column, index or query parameter is added, and nothing is written.

#### Scenario: Titles in the list

- **GIVEN** a dashboard with a `KpiCard` titled "Revenue", a `LineChart` titled "Revenue by month" and a `Filter` labelled "Region"
- **WHEN** `GET /api/v1/dashboards` is sent
- **THEN** its row's `layout` items carry `title` "Revenue", "Revenue by month" and "Region", with `type` `KpiCard`, `LineChart` and `Filter`

#### Scenario: A widget with no title

- **WHEN** a `DataTable` has no `title`
- **THEN** its `layout` item has `type` `DataTable` and no `title` key

#### Scenario: Visibility is unchanged

- **WHEN** a caller who cannot view a dashboard lists dashboards
- **THEN** that dashboard's row, and so its widgets' titles, is not in the answer

### Requirement: The list says how many widgets no longer fit the source

`GET /api/v1/dashboards` SHALL add `brokenWidgets` (an integer) to a row, for a row whose `level` is `edit` or `manage` and for no other (a `view` row has no such key). It SHALL be the number of widgets of the dashboard's current version that no longer fit the columns of its source: those for which `validateWidget(widget, { schema, others })` of `@paneloom/catalog` has an issue with the code `unknown_column` or `type_mismatch`, the same check as "The comparison of a replacement" of `source-replace`. The schema SHALL be the stored columns of the source (`source.dataset.columns`, one table named `source.dataset.table`) for a CSV source; for a source of another type no schema is read and `brokenWidgets` SHALL be `0` (see the design's open question). Runs are not made: a slow or failed query never counts. A document that no longer reads counts `0`. The number SHALL fall to `0` as soon as the widgets are edited to fit or removed (it is computed from the current version on every list request, not stored). It is a count only: no column name, no widget title.

#### Scenario: Widgets that do not fit

- **GIVEN** a CSV source replaced by a file without `delivery_days`, and a dashboard with 2 widgets that use it and 3 that do not
- **WHEN** an editor calls `GET /api/v1/dashboards`
- **THEN** the row has `brokenWidgets` `2`

#### Scenario: Fixed

- **WHEN** one of the two is removed and the other edited to use another column
- **THEN** the row has `brokenWidgets` `0`

#### Scenario: A viewer

- **WHEN** a person with `view` level on the dashboard lists it
- **THEN** the row has no `brokenWidgets`

#### Scenario: Slow does not count

- **GIVEN** a widget whose last run timed out and whose columns exist
- **THEN** it is not counted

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
