## MODIFIED Requirements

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

### Requirement: Nothing is fixed for the person

A replacement SHALL NOT change any dashboard: no widget is edited, removed or re-pointed, no dashboard version is written and `updated_at` of a dashboard does not change. A widget whose column is missing or has another type SHALL show its normal error state: a run of it fails in the compile with `unknown_column` or in the database, the answer is `422` `query_rejected`, the widget shows what "A widget says which column is the problem" of `canvas` says (the general sentence "This query can't be run on the source as it is. Try editing the widget." with the code `E_QUERY_REJECTED` stays for every other cause), and the run is audited as `rejected` as any such run is. Dashboard filters that name a column the table no longer has SHALL be skipped as `column_not_in_table` for the widgets they target, which keep running. The person can then edit the widget (by hand or with AI), remove it, or replace the file again.

#### Scenario: Dashboards untouched

- **GIVEN** a dashboard at version 4 with an affected widget
- **WHEN** the file is replaced
- **THEN** the dashboard is still at version 4 with the same `updated_at` and the same document, and `GET /api/v1/dashboards/{id}/versions` lists the same versions

#### Scenario: The widget shows its error

- **WHEN** the affected widget is run after the replacement
- **THEN** the answer is `422` `query_rejected`, and the screen shows the title "This column is missing" or "This column changed" of `canvas`, "Edit widget" and no code line; the other widgets of the dashboard show their data

#### Scenario: The widget can be fixed

- **WHEN** the person edits the affected widget with AI against the new schema, or removes it
- **THEN** the edit validates against the new columns and is stored as a new version, and `PUT` of the dashboard without the widget is accepted
