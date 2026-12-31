# source-replace Specification

## Purpose

TBD - created by archiving change replace-csv-source. Update Purpose after archive.

## Requirements

### Requirement: The comparison of a replacement

The comparison of a new file with a CSV source SHALL be by column name: the name is the SQL identifier the loader makes from the header (`sanitizeIdentifier`), the same name a widget's query uses, so a header that differs only in case, spaces or punctuation is the same column. The old columns are `source.dataset.columns` (`{ name, type }`, logical types `number`, `text`, `boolean`, `date`, `timestamp`); the new columns are those of the analysis of the file (`name`, `logicalType`). The result SHALL be:

- `columns.kept`: names in both with the same type;
- `columns.retyped`: `[{ name, from, to }]`, names in both with another type;
- `columns.added`: names only in the new file;
- `columns.removed`: names only in the old dataset;
- `rows` and `previousRows`: the row counts of the new file and of `source.dataset.rowCount`.

The affected widgets SHALL be found, for every dashboard of the source, by reading its current version (`readDocument`, as every read of a dashboard does) and, for each widget, running `validateWidget(widget, { schema, others })` of `@paneloom/catalog` against a schema made from the new columns: one table, named `source.dataset.table`, under the source's key, with the new column names and types. The issues counted SHALL be those with the code `unknown_column` (the column is `missing`) and `type_mismatch` (the column is `type_changed`); every other code is ignored, and so is `filter_too_many_values` (the analysis has no distinct counts). The column of an issue is the `field` of the measure, dimension or filter at the issue's path. A widget is affected when it has at least one such issue; its `columns` are the distinct `{ name, problem }` of its issues, in the order of the query. A column that was removed, added or retyped and that no widget uses SHALL NOT affect any widget. A stored version of a dashboard that no longer reads SHALL be listed with no widgets and SHALL NOT make the call fail.

`dashboards` SHALL list every dashboard of the source, newest change first (`updated_at` descending, then `id`), as `{ id, title, widgets: [{ id, title, columns: [{ name, problem }] }] }` where `widgets` holds only the affected ones (it may be empty) and `title` is the widget's `title`, else its `label` (a Filter), else its id. `affected` SHALL be the number of affected widgets over all dashboards. No cell of the file and no sample value SHALL be in any of it.

#### Scenario: Same names keep working

- **GIVEN** a CSV source with `id`, `region`, `amount` and a dashboard whose widgets use `amount` and `region`
- **WHEN** the new file has the headers `ID`, `Region`, `Amount`, `Notes` and the same types
- **THEN** `kept` is `["id", "region", "amount"]`, `added` is `["notes"]`, `removed` and `retyped` are empty and `affected` is `0`

#### Scenario: A used column is missing

- **GIVEN** the same source and a dashboard "Sales" with the widgets "Revenue by region" (uses `region` and `amount`) and "Orders" (uses only `id`)
- **WHEN** the new file has `id` and `region` only
- **THEN** `removed` is `["amount"]`, the dashboard lists the widget "Revenue by region" with `columns` `[{ name: "amount", problem: "missing" }]`, the widget "Orders" is not listed, and `affected` is `1`

#### Scenario: A used column changed type

- **GIVEN** the widget "Revenue" sums `amount`, a `number`
- **WHEN** the new file has `amount` as `text` (one cell reads `n/a`)
- **THEN** `retyped` is `[{ name: "amount", from: "number", to: "text" }]`, the widget is affected with `{ name: "amount", problem: "type_changed" }`; and a widget that only counts rows is not

#### Scenario: A removed column that nothing uses

- **WHEN** a column no widget uses is missing from the new file
- **THEN** it is in `removed` and `affected` is `0`

#### Scenario: A Filter widget

- **GIVEN** a Filter widget on `region` and the new file has no `region`
- **THEN** the Filter widget is affected with `region` `missing`; the widgets it targets are not, because they do not use the column

#### Scenario: Several dashboards

- **GIVEN** a source with 3 dashboards, two with an affected widget
- **THEN** `dashboards` has 3 entries, two with `widgets` and one with `[]`, and `affected` counts the widgets of the first two

### Requirement: Preview of a replacement

`POST /api/v1/sources/{id}/csv/preview` with `Content-Type: text/csv` or `text/tab-separated-values` (a charset parameter is allowed) and the file as the raw body SHALL analyse the file with `previewCsv` of `@paneloom/data` (default limits; no database is written or read for the file) and answer `200` with `{ rows, previousRows, columns: { kept, retyped, added, removed }, dashboards, affected }` of "The comparison of a replacement", where every widget of `dashboards` also carries its `type` (the widget's component, e.g. `BarChart`, `KpiCard`, `Filter`), so that the screen can draw its icon. It SHALL change nothing: no dataset, no row, no audit entry. It SHALL be `admin` only. Answers, in this order of checks: `404` `source_not_found` (also for an id that is not a UUID); `409` `source_not_csv` when the source is not a `csv` source; `503` `csv_disabled` when the sandbox variables are not set; `415` `unsupported_media_type` for another content type; `413` `payload_too_large` above the byte limit; `422` `csv_invalid` with `reason` and `row` exactly as `csvUploadError` makes them for an upload (the same function), never a cell. The header `x-paneloom-filename` is accepted and ignored.

#### Scenario: A preview

- **GIVEN** a CSV source with 2 rows and the columns `id`, `name`, `amount`
- **WHEN** an admin posts `id,name\n1,a\n2,b\n3,c\n` to `/csv/preview`
- **THEN** the answer is `200` with `rows` `3`, `previousRows` `2`, `removed` `["amount"]`, `added` `[]`, and the source, its dataset and its schema are unchanged, no new schema exists in the sandbox, and no audit row was written

#### Scenario: A widget carries its type

- **GIVEN** the widget "Revenue" (a `KpiCard`) uses `amount`, which the new file lacks
- **WHEN** the preview is made
- **THEN** its entry in `dashboards[].widgets` is `{ id, title: "Revenue", type: "KpiCard", columns: [{ name: "amount", problem: "missing" }] }`

#### Scenario: A PostgreSQL source

- **WHEN** the route is called for a PostgreSQL source
- **THEN** the answer is `409` `source_not_csv`

#### Scenario: Errors of the file

- **WHEN** the body is empty, has 201 columns, is `a,b\n1,2,3\n`, is over 50 MiB, and when the content type is `application/json`
- **THEN** the answers are `422` `csv_invalid` with `reason` `csv_empty`, `csv_too_many_columns`, `csv_malformed` (with `row` `2`), `413` `payload_too_large` and `415` `unsupported_media_type`; none carries a cell

#### Scenario: Not an admin and unknown source

- **WHEN** an `editor` calls the route, and an admin calls it for `00000000-0000-4000-8000-000000000000`
- **THEN** the answers are `403` and `404` `source_not_found`

#### Scenario: Disabled

- **GIVEN** a service started without the sandbox variables
- **WHEN** the route is called for a CSV source
- **THEN** the answer is `503` `csv_disabled`

### Requirement: Replace the file of a CSV source

`PUT /api/v1/sources/{id}/csv?affected=<N>` with `Content-Type: text/csv` or `text/tab-separated-values` (a charset parameter is allowed) and the file as the raw body SHALL replace the data of a `csv` source with the file and answer `200` `{ source, changes }`: `source` is the source view (with the new `dataset`), `changes` is `{ rows, previousRows, columnsKept, columnsRetyped, columnsAdded, columnsRemoved, widgetsAffected }`, all integers, and `dashboards` is the `dashboards` of "The comparison of a replacement" for the file just loaded, with the dashboards that have no affected widget left out (an empty array when `widgetsAffected` is `0`), so that the screen can say where to fix what broke without another request. It is read inside the transaction of the swap from the same documents that were checked against `affected`, so it names exactly `widgetsAffected` widgets. It SHALL be `admin` only. The source's `id`, `key`, `name`, `currency` and `createdAt`, its dashboards and their versions SHALL NOT change. The new dataset SHALL have the table name of the old one (`source.dataset.table`, given to `loadCsv` as `tableName`), whatever the file is called, so that `query.table` of every widget still names a table; `x-paneloom-filename` is accepted and ignored. The limits and the error mapping SHALL be those of the upload (`csvUploadError`, the same function): `413`, `415`, `422` `csv_invalid` with `reason` and `row`, `503` `csv_disabled`. `affected` is the number of affected widgets the person was shown: it SHALL be absent or a whole number of at most 9 digits (else `400` `invalid_request`, path `/affected`). When the comparison finds at least one affected widget and `affected` is absent or is not that number, nothing SHALL be replaced and the answer SHALL be `409` `widgets_affected` with `preview`, the body of the preview route for this file. When it finds none, `affected` is optional and `affected=0` is accepted. Checks, in order: `404` `source_not_found`; `409` `source_not_csv`; `503` `csv_disabled`; `400` for `affected`; the file (`413`, `415`, `422`); `409` `widgets_affected`; `409` `source_changed` (see "The swap").

#### Scenario: Replace with the same columns

- **GIVEN** a CSV source of 2 rows and `id`, `name`, `amount`, with a dashboard
- **WHEN** an admin puts `id,name,amount\n1,a,10\n2,b,20\n3,c,30\n` without `affected`
- **THEN** the answer is `200`, `source.dataset.rowCount` is `3`, `changes` is `{ rows: 3, previousRows: 2, columnsKept: 3, columnsRetyped: 0, columnsAdded: 0, columnsRemoved: 0, widgetsAffected: 0 }`, `GET /api/v1/sources/{id}/schema` lists the table with the same name and the 3 rows are what a widget run returns, and the dashboard is unchanged (same version number)

#### Scenario: The answer names where to fix

- **GIVEN** the new file removes a column that 2 widgets of the dashboard "Shop sales" use, and the call has `affected=2`
- **WHEN** the answer is `200`
- **THEN** `changes.widgetsAffected` is `2` and `dashboards` holds one entry, "Shop sales", with those 2 widgets (`id`, `title`, `type`, `columns`); for a file that breaks nothing `dashboards` is `[]`

#### Scenario: The table name is kept

- **GIVEN** the source was uploaded as `shop_orders.csv`
- **WHEN** the replacement is sent with `x-paneloom-filename: Q4 export.tsv`
- **THEN** the schema still has the table `shop_orders` and no table `q4_export`

#### Scenario: Columns change

- **WHEN** the new file has other columns than the old one and no widget uses a column that is gone
- **THEN** the answer is `200` and `changes` counts the added, removed and retyped columns

#### Scenario: Affected widgets need the number

- **GIVEN** the new file removes a column that 2 widgets use
- **WHEN** the call has no `affected`, `affected=1` and `affected=3`
- **THEN** each answer is `409` `widgets_affected` with `preview.affected` `2`, and the source still has its old dataset and rows

#### Scenario: Confirmed

- **WHEN** the same call has `affected=2`
- **THEN** the answer is `200` with `changes.widgetsAffected` `2`, and the source has the new data

#### Scenario: A bad number

- **WHEN** the call has `affected=x` or `affected=-1` or `affected=1234567890`
- **THEN** the answer is `400` `invalid_request` with the path `/affected`, before the file is read

#### Scenario: Not a CSV source, not an admin, not found

- **WHEN** the route is called for a PostgreSQL source, by an `editor`, and for an unknown id
- **THEN** the answers are `409` `source_not_csv`, `403` and `404` `source_not_found`, and nothing changed

#### Scenario: Same errors as the upload

- **WHEN** the body is empty, has 201 columns, has a row with too many fields, is over the limit, or has the content type `application/json`
- **THEN** the answers are `422` `csv_invalid` (`csv_empty`, `csv_too_many_columns`, `csv_malformed` with `row`), `413` and `415`, as for the upload, and the old data is still there

#### Scenario: A tab separated file

- **WHEN** the body is `id\tname\n1\ta\n` with `Content-Type: text/tab-separated-values`
- **THEN** the answer is `200` and the dataset has the columns `id` and `name`

### Requirement: The swap is atomic and keeps the old data on failure

The route SHALL work in this order: read and analyse the file and load it into a new dataset `d<16 hex digits>` (the schema `csv_<id>`, the reader granted, as an upload does); compare it with `source.dataset`; in ONE transaction lock the source row (`SELECT ... FOR UPDATE`), check that the source still exists and still has the dataset it was compared with, read its dashboards and recompute the affected widgets, check `affected`, `UPDATE sources SET dataset_id, dataset`, write the audit row, and commit; and only after the commit drop the old dataset (`dropDataset`, idempotent; a `dataset_not_found` is ignored, any other failure is logged at `error` with the source id and the old dataset id and never changes the answer, as when a source is deleted). Whatever fails or is refused before the commit (`413`, `415`, `422`, `409`, a database error, a closed connection) SHALL roll the transaction back and SHALL drop the new dataset (a failure to drop it is logged at `error` with the new dataset id); the source row, its old dataset and every row of it SHALL then be exactly as before. If the source was deleted meanwhile the answer is `404` `source_not_found`; if its dataset is no longer the one the file was compared with (another replacement committed first) the answer is `409` `source_changed` and nothing is replaced. An unexpected failure (not a refusal) SHALL write one audit row of kind `replace` with the status `error`.

#### Scenario: A failed load keeps the old data

- **GIVEN** a CSV source of 2 rows
- **WHEN** a file with 201 columns, and a file with a malformed row, are put
- **THEN** both answers are `422`, the source's `dataset` and its rows are as before, the sandbox has no schema other than the old dataset's, and no audit row of kind `replace` exists

#### Scenario: A failure in the transaction keeps the old data

- **GIVEN** the test store has a trigger that raises on an insert into `audit` with kind `replace`
- **WHEN** a valid file is put
- **THEN** the answer is `500`, the source row still has the old `dataset_id` and `dataset`, the new dataset was dropped, and the old rows are still readable through the source

#### Scenario: The old dataset goes after the commit

- **WHEN** a replacement succeeds
- **THEN** the sandbox has the schema of the new dataset and no longer the old one, and the old one was dropped after the source row pointed at the new one

#### Scenario: The drop fails

- **GIVEN** the old dataset was already dropped by hand
- **WHEN** a replacement succeeds
- **THEN** the answer is `200` and nothing is logged at `error`; and when the drop fails for another reason the answer is `200` and an `error` line names the source id and the old dataset id

#### Scenario: Two replacements at once

- **WHEN** two valid files are put at the same time
- **THEN** one answers `200` and the other `200` or `409` `source_changed` (when it was compared with the dataset the first replaced); afterwards the source has exactly one dataset and the sandbox has exactly that one schema for it

#### Scenario: Deleted meanwhile

- **WHEN** the source is deleted while its replacement is loading
- **THEN** the replacement answers `404` `source_not_found` and the new dataset does not remain in the sandbox

#### Scenario: A dashboard created meanwhile

- **GIVEN** the number `affected` was computed for 1 affected widget
- **WHEN** an editor saves a new dashboard with a second affected widget on the source after the file was loaded and before the transaction of the replacement takes its lock (the test holds the transaction back)
- **THEN** the answer is `409` `widgets_affected` with the new list, and the old data is still in place

### Requirement: Widgets that read the source meanwhile

A widget run reads the source row once, then opens its own connections to the dataset named by that row. When a replacement commits while a run is in flight: a query that already runs on the old dataset SHALL finish normally (the drop of the old schema waits for its table locks, which a query's own timeout bounds); a run that read the source row before the commit and connects after the old schema was dropped SHALL fail like a run against a missing table or an unreachable source (its normal error state) and the next run SHALL read the new row and work. The service SHALL NOT keep the old dataset for such runs, and a dashboard that is open keeps the rows it already shows until it reloads its widgets.

#### Scenario: A run during a replacement

- **GIVEN** a widget run that is executing a query on the old dataset
- **WHEN** a replacement commits and drops the old dataset
- **THEN** the run still returns its rows (or its normal `query_timeout`), and a run started after the commit returns rows of the new file

#### Scenario: A stale run

- **GIVEN** a run that read the source row before the commit
- **WHEN** it connects after the old schema was dropped
- **THEN** it answers with its normal error (`422` `query_rejected` or `502` `source_unreachable`), the audit row of the run says `rejected` or `unreachable`, and running the widget again succeeds

### Requirement: Nothing is fixed for the person

A replacement SHALL NOT change any dashboard: no widget is edited, removed or re-pointed, no dashboard version is written and `updated_at` of a dashboard does not change. A widget whose column is missing or has another type SHALL show its normal error state: a run of it fails in the compile with `unknown_column` or in the database, the answer is `422` `query_rejected`, the widget shows what "A widget says which column is the problem" of `canvas` says (the general sentence "This query can't be run on the source as it is. Try editing the widget." with the code `E_QUERY_REJECTED` stays for every other cause), and the run is audited as `rejected` as any such run is. Dashboard filters that name a column the table no longer has SHALL be skipped as `column_not_in_table` for the widgets they target, which keep running. The person can then ask AI to fix the widget ("Ask AI to fix"), edit it, remove it, or replace the file again.

#### Scenario: Dashboards untouched

- **GIVEN** a dashboard at version 4 with an affected widget
- **WHEN** the file is replaced
- **THEN** the dashboard is still at version 4 with the same `updated_at` and the same document, and `GET /api/v1/dashboards/{id}/versions` lists the same versions

#### Scenario: The widget shows its error

- **WHEN** the affected widget is run after the replacement
- **THEN** the answer is `422` `query_rejected`, and the screen shows the title "This column is missing" or "This column changed" of `canvas`, "Ask AI to fix" and no code line; the other widgets of the dashboard show their data

#### Scenario: The widget can be fixed

- **WHEN** the person edits the affected widget with AI against the new schema, or removes it
- **THEN** the edit validates against the new columns and is stored as a new version, and `PUT` of the dashboard without the widget is accepted

### Requirement: Audit of a replacement

A successful replacement SHALL write, in the same transaction as the swap, one audit row of kind `replace` for the source: `status` `ok`, `source_id` the source, `dashboard_id` `null`, the actor, and `text` "Replaced the file of <source name> (<rows> rows, <columns> columns; <a> added, <r> removed, <t> retyped, <w> affected widgets)" with the counts of `changes`. The row SHALL hold no data row, no cell, no sample value and no column name. An unexpected failure writes one row with `status` `error` and `text` "Replacing the file of <source name> failed", outside the transaction; a refusal (`4xx`) writes nothing. `GET /api/v1/runs?kind=replace` SHALL return them, and its `400` message for an unknown kind SHALL read "Must be generate, edit, run, delete, chat or replace." The preview route writes no row.

#### Scenario: The log after a replacement

- **WHEN** an admin replaces the file of a source called "Shop orders" with a file of 3 rows and 3 columns, one column added
- **THEN** `GET /api/v1/runs?kind=replace` has one row with `status` `ok`, the source id, `dashboardId` `null`, the actor, and `text` "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)", and the serialised row contains no cell of the file

#### Scenario: Refusals write nothing

- **WHEN** a replacement is refused with `422`, `409` or `403`
- **THEN** no row of kind `replace` was written

### Requirement: Migration for the kind `replace`

A migration `0012_audit_replace.sql` SHALL drop and re-add the `audit_kind_check` constraint of `audit` so that `kind` allows `'generate', 'edit', 'run', 'delete', 'chat'` and `'replace'`, with the comment about the brief lock on `audit` that `0010` and `0011` carry. It SHALL touch no other table. An upgrade fixture of the store before it, `store-0011-v2.sql` (migrations up to `0011_dashboard_messages`, dashboards at version 2), SHALL be added to `packages/backend/test/fixtures/upgrade` with its paragraph in the README of that folder, made by the code before this change as the README describes, with test values only; `upgrade-0011.integration.test.ts` SHALL restore it, check that kind `replace` is refused before the migration, run `migrate`, and check that old rows are unchanged, `replace` is accepted and an unknown kind is refused. Every test that lists the applied migration versions SHALL list `12` after `11`.

#### Scenario: Upgrade from a store before 0012

- **GIVEN** a database restored from `store-0011-v2.sql`
- **WHEN** an insert with kind `replace` is tried, then `paneloom-backend migrate` runs, then the insert is tried again
- **THEN** the first fails on `audit_kind_check`, the migration succeeds (versions 1 to 12), the dashboards and audit rows are unchanged, and the second succeeds; kind `nope` still fails

#### Scenario: The fixture check

- **WHEN** `upgrade-fixture.test.ts` runs with the new migration
- **THEN** it passes only because `store-0011-v2.sql` exists

### Requirement: Replacing is a write to the sandbox only

A replacement SHALL write only to the sandbox database (a new schema through the writer role, dropping the old one) and to the internal store (the source row and the audit row). It SHALL NOT open a connection to a PostgreSQL source, SHALL NOT send any part of the file or of the comparison to a model or to any other service, and SHALL NOT log a cell, a column name or a file name; the structured log line of a replacement carries the source id, the counts and the actor id. A CSV source SHALL still never receive a writable connection for queries: the reader role stays the only role widgets use.

#### Scenario: No egress

- **WHEN** a replacement runs with a model provider that fails any call
- **THEN** the replacement succeeds and the provider received no request

#### Scenario: Nothing in the log

- **WHEN** a replacement of a file with the cell `CANARY-CELL` and the header `canary_col` finishes
- **THEN** no log line contains `CANARY-CELL`, `canary_col` or the file name

### Requirement: Only new breakage counts

A widget SHALL be affected only for an issue (the same column and problem) it has against the new columns and does not have against the source's current columns. The preview, the 409 check and the replacement SHALL count alike.

#### Scenario: Already broken

- **WHEN** a widget already misses a column and the new file has the same columns
- **THEN** it is not counted and nothing asks to confirm

### Requirement: The time of a replacement is stored

A replacement SHALL store its time as `replaced_at` of the source, in the transaction of the swap. The source view SHALL carry it as `replacedAt` (ISO 8601) in every answer that returns a source, and leave the key out when the file was never replaced. A refused or failed replacement, a rename and a settings change SHALL NOT touch it. `createdAt` and the order of the list stay.

#### Scenario: Replaced

- **WHEN** an admin replaces the file of a CSV source
- **THEN** the `200` and the next `GET /api/v1/sources` carry `replacedAt`, and `createdAt` is unchanged

#### Scenario: Refused

- **WHEN** a replacement answers `409` `widgets_affected`
- **THEN** `replacedAt` is as before

### Requirement: Migration for the time of a replacement

Migration `0035_source_replaced_at.sql` SHALL add the nullable `sources.replaced_at timestamptz` and fill it for CSV sources from the newest `audit` row of kind `replace` with status `ok` of that source; with none it stays null. It SHALL change nothing else. The upgrade fixture `store-0034-v2.sql` and its test SHALL be added as for earlier migrations.

#### Scenario: Upgrade

- **GIVEN** a store at 0034 with one CSV replaced twice and one never replaced
- **WHEN** `migrate` runs
- **THEN** the first has the time of its second replacement and the second has null
