## ADDED Requirements

### Requirement: Data checks in introspection

`IntrospectOptions` SHALL accept `signals?: boolean` (default `false`; any other type is `invalid_config`). With `signals: true`, the introspection of a PostgreSQL, MySQL/MariaDB or CSV source SHALL add:

- to a table of `kind` `table` or `materialized_view` (never a `view`): `rows`, the number of its rows, exact when a bounded count over at most 100 001 rows finds at most 100 000. Otherwise it is the planner's estimate (PostgreSQL `pg_class.reltuples` when at least 0, MySQL `information_schema.TABLES.TABLE_ROWS`) rounded to two significant digits, with `rowsEstimated: true`. With no estimate there is no `rows`.
- to a column that `idLikeColumns(table, hidden)` returns: `unique: true` when its `nn` non-null values have `d = nn` distinct values; `duplicates: nn − d` when `d < nn` and `d ≥ 0.9 × nn`; nothing otherwise. This is read only for a table whose estimate is at most 100 000 rows (or that has no estimate), and kept only when the bounded count was exact.
- to any column that is not hidden, not matched by `PERSONAL`, and is the only column of the primary key or of a valid, non-partial unique index: `unique: true`, from the catalog, with no table read, whatever the table's size.
- to a `number` column that is not id-like, not hidden and not matched by `PERSONAL`, at most 20 per table in schema order: `hasNegative: true` when a value below 0 is found and `hasZero: true` when a value equal to 0 is found, over at most the first 100 000 rows. A flag that is not found SHALL be absent, never `false`.

Every table SHALL be read by at most one query, a bounded subquery `LIMIT 100001`, in the read-only introspection transaction. PostgreSQL runs it in its own savepoint. Each statement has a 2-second limit, the same mechanism as the distinct counts. At most 40 tables are read, in schema order, and the checks stop at 8 seconds in all. A table whose query fails or times out SHALL keep only what the catalog gives (`rows` from the estimate with `rowsEstimated`, and the `unique` of its keys), and the introspection SHALL NOT fail because of it. No value, minimum or maximum SHALL be read into the result. Only counts and booleans are read. A hidden column SHALL get no data check. Without `signals`, no query of this requirement SHALL run and no field of it SHALL be present.

#### Scenario: The helpdesk seed

- **GIVEN** the helpdesk seed loaded (400 tickets; every 20th `ticket_no` repeats the previous one; `resolution_minutes` is `-1` on 23 rows and never 0)
- **WHEN** it is introspected with `signals: true`
- **THEN** `tickets` has `rows` 400 and no `rowsEstimated`, `id` has `unique: true`, `ticket_no` has `duplicates: 20`, `resolution_minutes` has `hasNegative: true` and no `hasZero`, and no column carries a value from the rows

#### Scenario: A reference column is not reported

- **GIVEN** an `orders` table of 1 000 rows whose `customer_id` has 200 distinct values
- **WHEN** it is introspected with `signals: true`
- **THEN** `customer_id` has neither `unique` nor `duplicates`

#### Scenario: A big table

- **GIVEN** a table of 2 345 678 rows that has been analysed, with a primary key `id` and a number column `amount` that has a negative value among the first 100 000 rows
- **WHEN** it is introspected with `signals: true`
- **THEN** `rows` is 2 300 000 with `rowsEstimated: true`, `id` has `unique: true`, no id-like column has `duplicates`, `amount` has `hasNegative: true`, and no `count(DISTINCT ...)` was sent for that table

#### Scenario: Hidden, personal and views

- **WHEN** a hidden number column, a column named `salary`, and a view are introspected with `signals: true`
- **THEN** none of them has a data check, and the view has no `rows`

#### Scenario: A slow table

- **GIVEN** a table whose check query exceeds 2 seconds
- **WHEN** it is introspected with `signals: true`
- **THEN** the introspection succeeds, that table has only its catalog facts, and the other tables have theirs

#### Scenario: Off

- **WHEN** it is introspected without `signals`
- **THEN** no table or column has `rows`, `rowsEstimated`, `unique`, `duplicates`, `hasNegative` or `hasZero`, and the queries sent are the ones sent before this change

### Requirement: The setting

`qualitySignals` SHALL be a stored boolean setting, `true` by default, also for an installation that is upgraded. This requirement extends "Settings" of `sources-api`: `GET /api/v1/settings` and the answer of `PUT` SHALL hold `qualitySignals` for every role, and `model.categories.qualitySignals` SHALL equal it. `PUT /api/v1/settings` SHALL accept `qualitySignals` as an optional boolean (an `admin` only, as for the other keys; absent leaves it unchanged; any other type is `400` `invalid_request`). Every introspection that builds a model prompt (generate, edit, chat) SHALL pass `signals: settings.qualitySignals`. The schema route and widget runs SHALL NOT read data checks.

#### Scenario: Default

- **WHEN** an installation is new or was upgraded
- **THEN** `GET /api/v1/settings` has `qualitySignals: true` and `model.categories.qualitySignals: true`

#### Scenario: Off

- **WHEN** an admin sends `PUT /api/v1/settings` with `qualitySignals: false` and then a dashboard is generated
- **THEN** the introspection sends no data-check query and the prompt carries none of the fields, with the ids and messages of today

#### Scenario: Only an admin changes it

- **WHEN** an editor or a viewer sends `qualitySignals`
- **THEN** the answer is `403`, as for the other settings

#### Scenario: Old clients

- **WHEN** `PUT /api/v1/settings` is sent with `{ includeSamples, redactColumns }` only
- **THEN** `qualitySignals` is unchanged

### Requirement: What Settings says

This requirement extends "Where data goes", "Sample values and hidden columns", "Turning a privacy switch on with a remote model asks first" and "Data & privacy for a non-admin" of `settings-screen`, and "Settings that apply at once are switches" of `form-components`. "Where your data goes" SHALL show, for every role, the line "Row counts and data checks: sent" or "Row counts and data checks: not sent" from `model.categories.qualitySignals`, with the sentence "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal." An admin SHALL have a `Switch` "Send row counts and data checks" with the same sentence as its help. It applies at once like the other two switches, and every `PUT` that a switch or "Save hidden columns" sends SHALL also carry `qualitySignals` (the new value for this switch, the saved one otherwise). Turning it on with a remote model SHALL first open the alert dialog "Send row counts and data checks to <target>?" saying "Row counts and data checks will be sent to <target>.", with "Turn on" and "Cancel" and the behaviour of the other two dialogs. Turning it off SHALL apply at once.

#### Scenario: On

- **WHEN** the setting is on
- **THEN** the line reads "Row counts and data checks: sent" with the sentence

#### Scenario: An admin turns it off

- **WHEN** an admin turns the switch off
- **THEN** no dialog opens, the call is `PUT /api/v1/settings` with `qualitySignals: false` and the saved other values, "Settings saved." shows, and the line reads "Row counts and data checks: not sent"

#### Scenario: On with a remote model

- **GIVEN** `qualitySignals` is false and the model is remote at `api.example.test`
- **WHEN** the admin turns the switch on
- **THEN** the dialog "Send row counts and data checks to api.example.test?" opens, focus is on "Cancel", and no request is made until "Turn on" is pressed

#### Scenario: A viewer

- **WHEN** a viewer opens Settings
- **THEN** the line is shown and there is no switch

### Requirement: What the prompt carries

The schema block of every prompt (`prompt-builder`, "The data blocks") SHALL carry, from `SchemaInput`: on a table, `"rows"` (an integer) and `"rowsEstimated": true` after `"kind"` and before `"columns"`; on a visible column, after `"nullable"` and `"distinct"` and before `"values"` or `"samples"`, `"unique": true` or `"duplicates": <integer ≥ 1>` (never both), then `"hasNegative": true`, then `"hasZero": true`. Any other value of these keys (a `false`, a non-integer, a negative count, a string) SHALL be left out of the block, not sent. A redacted column SHALL carry none. The fields SHALL count toward the character budget and SHALL be cut with their table. `SchemaInput` SHALL accept the fields, and `sourceSchemaOf` and `toSourceSchema` SHALL NOT carry them (the validator does not use them).

#### Scenario: The helpdesk block

- **WHEN** the generate prompt is built for the helpdesk schema with its data checks
- **THEN** the `tickets` table has `"rows":400` after `"kind"`, `ticket_no` has `"duplicates":20`, `resolution_minutes` has `"hasNegative":true`, and no message contains `-1` or `99999` from the data

#### Scenario: Bad input is not sent

- **WHEN** a column has `hasNegative: false`, `duplicates: -3` and `unique: "yes"`
- **THEN** the block of that column has none of those keys

#### Scenario: Hidden

- **WHEN** a redacted column has `duplicates: 5`
- **THEN** neither its name nor the count is in any message
