# audit-log Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: What is recorded

Every call that reaches the model layer or runs a query SHALL write exactly one audit entry, after the call ends, whatever its result: `POST /api/v1/generate` (kind `generate`), the edit endpoint (kind `edit`), the run endpoint (kind `run`). An entry is `{ id, at, kind, status, durationMs, sourceId, dashboardId, widgetId?, text?, sql?, params?, model?, promptIds? }`: `id` a UUID, `at` the ISO 8601 UTC time the call ended, `status` the result status (`ok`, `partial`, `clarification`, `failed` for the model flows, `ok`, `rejected`, `timeout`, `unreachable` for runs), `dashboardId` `null` when no dashboard exists (a generation that stored none), `text` the request or instruction (model flows only), `sql` and `params` the executed query (run only), `model` and `promptIds` from the trace (model flows only). An entry SHALL NOT contain sample values, result rows, secrets, model output or prompt text. A call rejected before work starts (`400`, `401`, `404`) writes no entry. If writing the entry fails, the call's answer SHALL NOT change and the failure is logged without any entry content.

#### Scenario: Generation is recorded

- **WHEN** a successful generation with `REQUEST` ran
- **THEN** `GET /api/v1/runs` lists one entry with `kind` `"generate"`, `status` `"ok"`, `text` `REQUEST`, `sourceId` the source, `dashboardId` the new dashboard, `model` the model name of the trace and `promptIds` `["generate@1"]`

#### Scenario: Run is recorded with its SQL

- **WHEN** the widget `leads-total` was run
- **THEN** an entry has `kind` `"run"`, `status` `"ok"`, `widgetId` `"leads-total"`, and `sql` and `params` equal those of the run's answer

#### Scenario: Nothing sensitive

- **GIVEN** samples enabled, a result row containing `CANARY-ROW`, and a model answer containing `CANARY-ANSWER`
- **WHEN** the entries are read
- **THEN** their serialisation contains neither of the two canaries nor `SECRET_KEY` nor `T`

#### Scenario: Rejected calls

- **WHEN** a generation with an invalid body and a run for an unknown widget were sent
- **THEN** `GET /api/v1/runs` has no entry for them

#### Scenario: Failures count

- **WHEN** a generation fails with `provider_unreachable` and a run times out
- **THEN** the entries have `status` `"failed"` and `"timeout"`

### Requirement: Reading the log

`GET /api/v1/runs?limit=<n>&before=<id>&dashboardId=<uuid>&kind=<kind>` SHALL answer `200` `{ runs: [entry...], next: <id> | null }`, newest first (by `at`, then `id`), at most `limit` entries (1 to 200, default 50; another value is `400` `invalid_request`), those older than the entry `before` if given (an unknown `before` is `400`), filtered by `dashboardId` and `kind` if given; `next` is the id to pass as `before` when more entries exist. Entries SHALL stay after their dashboard or source is deleted. There is no way to change or delete an entry through the API.

#### Scenario: Paging

- **GIVEN** 5 entries
- **WHEN** `GET /api/v1/runs?limit=2` is sent, then with `before` set to `next`, then again
- **THEN** the three pages have 2, 2 and 1 entries, all 5 distinct and newest first, and the last `next` is `null`

#### Scenario: Filters

- **WHEN** `GET /api/v1/runs?kind=run` and `?dashboardId=<id>` are sent
- **THEN** only matching entries are returned

#### Scenario: Survives deletion

- **WHEN** the dashboard of an entry was deleted
- **THEN** the entry is still listed with its `dashboardId`

#### Scenario: Read-only

- **WHEN** `DELETE /api/v1/runs`, `PUT /api/v1/runs` and `DELETE /api/v1/runs/<id>` are sent
- **THEN** the answers are `405` or `404`, and the entries are unchanged

### Requirement: A refused run is recorded

A widget run that the cost guard refused SHALL write exactly one audit entry of kind `run` with `status` `refused`, `sql` and `params` the compiled query that was not executed (as for the other run statuses), and `text` a line of counts only, in the form "Estimated cost <C> (limit <L>), <R> rows held (limit <M>)" with integers (a limit that is off is written `off`). The entry SHALL NOT contain the plan, a node type, a table or index name beyond those already in `sql`, or any value other than the parameters of the run. `refused` is a status of runs next to `ok`, `rejected`, `timeout` and `unreachable`; `rejected` keeps its meaning (a query the compiler refused, a budget). A run that ends because the estimate timed out is `timeout`, and a refused extra aggregate writes no entry. `GET /api/v1/runs` lists the entry like any other and shows `text` for it.

#### Scenario: A refusal is recorded

- **GIVEN** the heavy widget of the cost guard scenarios with `QUERY_MAX_COST=1000`
- **WHEN** it is run once
- **THEN** `GET /api/v1/runs?kind=run` lists one entry with `status` `refused`, `sql` and `params` of the widget, and `text` "Estimated cost <C> (limit 1000), <R> rows held (limit 5000000)" where `C` and `R` are the integers of the refusal

#### Scenario: Nothing of the plan

- **WHEN** the entry is serialised
- **THEN** it contains no `Seq Scan`, `Sort`, index name or `Plan`, and no result row

### Requirement: Exports are recorded

Every export that reaches the source SHALL write exactly one audit entry of kind `export`, after the query ends, whatever its result: `status` `ok`, `rejected` (the compiler refused the query, or the source's budget was spent), `refused` (the cost guard refused the plan, `422` `query_too_expensive`), `timeout` or `unreachable`. The rest is as `widget-data-export` stated it: the ids, the actor, `sql` and `params`, the `text` of an `ok` entry, no row, cell, header, title or file name, and no entry for a call refused before the query is attempted.

#### Scenario: A refused plan

- **GIVEN** a widget whose plan costs more than `QUERY_MAX_COST`
- **WHEN** it is exported
- **THEN** the answer is `422` `query_too_expensive` and one entry of kind `export` with status `refused` is written

### Requirement: Jobs and notifications are recorded

The audit log SHALL have four new kinds. `alert` and `report`: the query of one fire or one "run now" of a job, written by the run path (`executeWidget`) with the job's service actor (`actor_id` `job:<job id>`, `actor_kind` `job`, `actor_label` `scheduler`), the widget's and dashboard's ids, the source id, `sql` and `params` as a `run` entry holds them, and a `status` of the run path (`ok`, `rejected`, `timeout`, `unreachable`, `refused`); a run now has the text "Run now". `notify`: one entry for every delivery that reaches a final outcome (`ok` sent, `failed`, `blocked`, `dropped`) and one for every test send, with the job's dashboard and widget ids, no source id, and `text` "<channel> <event>: <class>, attempt <n>" (`test` for a test send); it SHALL NOT hold an address, a URL, a host, a header, a body, a secret or a job name. `job`: one entry for each creation, change, deletion, pause or resume (`enabled`), state reset, destination creation, change, rotation and deletion, written with the acting person's actor, with `text` naming the kind, the job's or destination's id and the names of the fields that changed ("Updated alert <id>: schedule, recipients; state reset"), never a value or an address. If writing an entry fails the answer SHALL NOT change and the failure is logged without content. `GET /api/v1/runs?kind=` SHALL accept the four kinds, and the answer for an unknown kind SHALL list every accepted kind, "Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job or access." when this was written (`access` came with `resource-access`)

The `audit.kind` check SHALL allow the four kinds through the migration of this change (`0015_alerts_reports.sql` when this was written), which rebuilds `audit_kind_check` and notes that it briefly locks `audit`, and the migration SHALL come with an upgrade fixture of the store before it, as `upgrade-test` requires.

#### Scenario: A fire is recorded

- **WHEN** an alert fires and triggers, and its notice is sent by email
- **THEN** `GET /runs?kind=alert` lists one entry with the job's actor, `sql` and `params`; `kind=notify` lists one with `ok` and text "email alert.triggered: 2xx, attempt 1"

#### Scenario: Nothing sensitive

- **GIVEN** the canaries of `notification-delivery`
- **WHEN** every audit entry written by the scenarios is serialised
- **THEN** none contains a canary

#### Scenario: Management is recorded

- **WHEN** an editor changes an alert's schedule and recipients, and an admin rotates a webhook secret
- **THEN** two `job` entries exist with the acting actors and the changed field names, and neither holds an address or a secret

#### Scenario: The migration

- **WHEN** `paneloom migrate` runs on the fixture of the store before the migration
- **THEN** the old migrations keep their checksums, the new one is applied, and an entry of each new kind can be written

### Requirement: Changes of access are recorded

This requirement extends "What is recorded" of the living `audit-log`. A grant, a change of a grant's level, a revoke, a change of `access` and a cross-source move of a dashboard and a change of a dashboard's source in the chat SHALL write one entry of the new kind `access` in the same transaction as the change, with the actor, `dashboardId` or `sourceId`, status `ok` and a `text` of one of these shapes: `Granted <level> on dashboard <title> to <kind> <name>`, `Changed <title> for <kind> <name> to <level>`, `Revoked <level> on source <name> from <kind> <name>`, `Set dashboard <title> to restricted`, `Set source <name> to open`, and, for a dashboard moved to another source, `Cleared the chat of dashboard <title> (source changed)` (written by the move, with the new source's id as `sourceId`) and `Changed the source of dashboard <title>` (written by `POST /dashboards/{id}/source` when it keeps the chat, with the new source's id as `sourceId`; it is the entry Activity shows for the change; the title is a label and the text holds no chat text, no message count and no id). A user SHALL be named by the display label without an email address, a group by its name, a token by its name; the text SHALL NOT hold an id of a person, a token value or a credential. A refused request (a `404` or `403` by grant) SHALL write no entry; it SHALL count in `paneloom_access_denied_total{resource,verb}` and write one `info` log line with the actor id, the route template and the status, never the id asked for. The kind check of the store SHALL accept `access`. `GET /runs` stays `admin` only and filters by the new kind like the others.

#### Scenario: A grant is recorded

- **WHEN** an admin grants `view` on a dashboard to the group `finance`
- **THEN** one `access` entry with the admin as actor and "Granted view on dashboard ... to group finance" exists, in the same transaction as the grant

#### Scenario: A refusal is not a row

- **WHEN** a caller with no grant sends 50 requests for one restricted dashboard
- **THEN** the audit has no new row, the counter has risen by 50 and the log lines name no dashboard id

#### Scenario: A failed grant leaves no entry

- **WHEN** a grant fails (`400`, or the transaction rolls back)
- **THEN** no `access` entry is stored

#### Scenario: A move is recorded

- **WHEN** an editor moves a dashboard to another source
- **THEN** one `access` entry "Cleared the chat of dashboard <title> (source changed)" exists, in the move's transaction

#### Scenario: A source change in the chat is recorded

- **WHEN** an editor changes the source of a dashboard in the chat and the chat is kept
- **THEN** one `access` entry "Changed the source of dashboard <title>" exists, in the same transaction as the change, and Activity lists it

### Requirement: A paused job is recorded

This requirement extends "Changes of access are recorded" of `per-resource-access` and the living `audit-log`. When the scheduler pauses a job because its creator no longer has the access that `resource-access` requires, it SHALL write one entry of the existing kind `job` whose `text` is exactly `Paused job <kind>: access_lost`, `<kind>` being `alert` or `report`. The text SHALL NOT hold a group, an email address, a principal id, a grant, a level or a name of the creator. The entry SHALL carry what the existing `job` entries of the scheduler carry and nothing about the creator beyond that. One pause SHALL write one entry (a job that is already disabled is not claimed, so it writes none). A `409 access_lost` answer of `POST .../test` SHALL write no entry.

#### Scenario: The sentence

- **GIVEN** a report on a restricted dashboard whose creator's grant was deleted
- **WHEN** its next fire is claimed
- **THEN** one `job` entry with the text `Paused job report: access_lost` exists, and no other entry for the pause

#### Scenario: Nothing personal

- **GIVEN** an alert created by a person with groups `finance` and `ops`, paused for `access_lost`
- **WHEN** the audit is read as an admin
- **THEN** the entry's text contains no group name, no email address and no id of a person or a token

#### Scenario: A refused test writes nothing

- **WHEN** `POST /alerts/{id}/test` answers `409 access_lost`
- **THEN** the audit has no new row

### Requirement: A rejected entry names its reason

This requirement extends "What is recorded", "Exports are recorded" and "Jobs and notifications are recorded" without restating them. An entry whose `status` is `rejected` SHALL carry `reason`, the class of the refusal: `budget_exceeded` when the source's budget was spent, `query_rejected` when the compiler or the read-only check refused the query. The run path SHALL write it with the entry, from the class it already has. Every other entry, and every entry written before this change, SHALL have no reason. `GET /api/v1/runs` SHALL return `reason` when it is set and leave the key out otherwise. It SHALL be one of these fixed codes, never a message, a value, SQL or a name. One migration (the next free number) SHALL add the nullable column `audit.reason` (`text`, checked to be one of the codes), additive, with the fixture of the store before it as `internal-store` and `upgrade-test` require. Nothing is written to a user data source, and there is still no way to change an entry.

#### Scenario: A spent budget

- **GIVEN** a source whose budget is spent
- **WHEN** a widget of it is run
- **THEN** `GET /api/v1/runs?kind=run` lists the entry with `status` `rejected` and `reason` `budget_exceeded`

#### Scenario: Other entries

- **WHEN** an `ok` run, a `refused` run and a `generate` entry are listed
- **THEN** none of them has the key `reason`

#### Scenario: Older entries

- **WHEN** the migration runs on the fixture of the store before it
- **THEN** it is applied, the old migrations keep their checksums, and the old rejected entries are listed without `reason`

### Requirement: An entry names its widget

This requirement extends "Reading the log" without restating it. An entry of `GET /api/v1/runs` that has a `widgetId` SHALL also hold `widgetTitle`: the title of that widget in the current version of the entry's dashboard, resolved when the log is read (one join for the page, not one read per entry). When the dashboard or the widget no longer exists, the key SHALL be left out. Nothing is stored for it: no column, no migration, no write. The entry still holds no result row or sample value; a widget title is a label the admin can already read.

#### Scenario: A widget that exists

- **GIVEN** a `run` entry of the widget `leads-total`, whose title in the dashboard's current version is "Leads this month"
- **WHEN** the log is read
- **THEN** the entry has `widgetId` `leads-total` and `widgetTitle` "Leads this month"

#### Scenario: A widget that is gone

- **GIVEN** the widget was removed from the dashboard after the entry was written, and another entry's dashboard was deleted
- **WHEN** the log is read
- **THEN** both entries keep their `widgetId` and have no `widgetTitle`

#### Scenario: The title follows the dashboard

- **WHEN** the widget is renamed after the entry was written and the log is read again
- **THEN** `widgetTitle` is the new title

### Requirement: A run entry carries the SQL to copy

An entry of `GET /api/v1/runs` that has `sql` SHALL also carry `copySql`: the query with every parameter filled in as a literal, by the rules of `copy-for-ai` "SQL for reading" (the same function, the dialect of the entry's source, no technical schema qualifier), and nothing else. An entry with no `sql` has no `copySql`. The field is additive and read-only: it is computed when the entry is read and stored nowhere, it adds no value that `sql` and `params` do not hold, and `sql` stays byte for byte what was run.

#### Scenario: Values filled in

- **GIVEN** a `run` entry whose `sql` has `"month" = $1 AND "day" >= $2` and whose `params` are `"month"` and `"2026-02-01"`
- **WHEN** the admin reads `GET /api/v1/runs`
- **THEN** the entry has `copySql` with `'month'` and `'2026-02-01'` in place of `$1` and `$2`, and `sql` is unchanged

#### Scenario: A quote

- **GIVEN** a param `O'Neil`
- **THEN** `copySql` holds `'O''Neil'`

#### Scenario: No SQL

- **GIVEN** a `chat` entry with no `sql`
- **THEN** it has no `copySql`

### Requirement: Settings, new sources and access tokens are recorded

This requirement extends "What is recorded", "Changes of access are recorded" and "Jobs and notifications are recorded" without restating them. The audit log SHALL have one new kind, `settings`, and these changes SHALL write entries, each with the acting person's or token's actor, `status` `ok`, `durationMs` 0 and no widget, no `sql`, no `params`, in the same transaction as the change:

- **A privacy switch.** `PUT /api/v1/settings` SHALL write one `settings` entry for each switch whose stored value changes: `text` "Sample values: on" or "Sample values: off" (`includeSamples`), "Category values: on" or "…: off" (`categoryValues`), "Row counts and data checks: on" or "…: off" (`qualitySignals`), the labels of the Data & privacy rows (`settings-screen` "Where data goes"). A switch sent with the value it already has writes nothing.
- **A hidden column.** For each entry that the call adds to or removes from `redactColumns`, one `settings` entry with `text` "Column <entry> hidden" (added) or "Column <entry> no longer hidden" (removed), `<entry>` as the admin wrote it in the list (`email`, `leads.name`, `*.email`: a name or a pattern, never a value). A call that leaves the list as it is (or omits it) writes none.
- **A new source.** `POST /api/v1/sources` and `POST /api/v1/sources/csv` SHALL write one `settings` entry with `text` "Added source <name> (<type>)", `<type>` "PostgreSQL", "MySQL", "MariaDB" (a MySQL-type source the server found to be MariaDB, as the app labels it) or "CSV", and the new source's id as `sourceId`. The text SHALL NOT hold a host, a port, a database name, a user, a password, a connection URL, a certificate or a file name.
- **An access token.** `POST /api/v1/tokens` SHALL write one `access` entry (the existing kind, "Changes of access are recorded") with `text` "Created token <name> (<role>)", and `DELETE /api/v1/tokens/{id}` one with `text` "Revoked token <name> (<role>)", `<name>` the token's name and `<role>` `viewer`, `editor` or `admin`. Revoking a token that is already revoked (`204`) writes no entry. The text and the entry SHALL NOT hold the token value, its hash, its id, its expiry or any prefix or substring of the value.

A call that fails (`400`, `401`, `403`, `404`, a rolled-back transaction) writes no entry. One call that changes several things writes one entry for each, all or none. `GET /api/v1/runs?kind=settings` SHALL be accepted, the answer for an unknown kind SHALL list it ("Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access or settings."), and entries are read by the `admin` only, as every entry (`GET /api/v1/runs` stays `admin` only, `roles`). Nothing is written to a user data source. The `audit.kind` check SHALL allow `settings` through one migration (the next free number, `0025` when this was written) that rebuilds `audit_kind_check` and notes that it briefly locks `audit`, with the upgrade fixture of the store before it, as `upgrade-test` requires.

#### Scenario: A switch

- **GIVEN** `includeSamples` is false
- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: true }`
- **THEN** `GET /api/v1/runs?kind=settings` lists one entry with the admin as actor and `text` "Sample values: on"

#### Scenario: Nothing changed

- **WHEN** an admin sends `PUT /api/v1/settings` with the stored values, and one with an invalid body
- **THEN** the audit has no new entry

#### Scenario: Hidden columns

- **GIVEN** `redactColumns` `["email"]`
- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: false, redactColumns: ["leads.name"] }`
- **THEN** two `settings` entries exist, "Column leads.name hidden" and "Column email no longer hidden", and none holds a value of a column

#### Scenario: A source is added

- **WHEN** an admin registers a PostgreSQL source named "Shop" with a password `P`, and uploads a CSV named "orders.csv" as the source "Orders"
- **THEN** two `settings` entries exist, "Added source Shop (PostgreSQL)" and "Added source Orders (CSV)", with the new sources' ids, and none holds `P`, the host, the user or "orders.csv"

#### Scenario: Tokens

- **WHEN** an admin creates the `editor` token "Grafana sync" with value `T`, revokes it, and revokes it again
- **THEN** two `access` entries exist, "Created token Grafana sync (editor)" and "Revoked token Grafana sync (editor)", and no entry, text, log line or `GET /api/v1/runs` answer holds `T`, its SHA-256 or its id

#### Scenario: A failed call leaves nothing

- **WHEN** a token is requested with a role above the creator's (`400`), a source with an unreachable host is refused, and an editor sends `PUT /api/v1/settings` (`403`)
- **THEN** the audit has no new entry

#### Scenario: Only an admin reads them

- **WHEN** an editor and an admin send `GET /api/v1/runs?kind=settings`
- **THEN** the editor gets `403` and the admin the entries

#### Scenario: The migration

- **WHEN** `paneloom migrate` runs on the fixture of the store before the migration
- **THEN** the old migrations keep their checksums, the new one is applied, and an entry of kind `settings` can be written

### Requirement: A renamed source is recorded

This requirement extends "Settings, new sources and access tokens are recorded". `PATCH /api/v1/sources/:id` that changes the name SHALL write one `settings` entry in the same transaction, with the actor, `status` `ok`, `durationMs` 0, the source's id as `sourceId`, no dashboard, no widget, no `sql` and no `params`, and `text` "Renamed source <old> to <new>", the names as stored. The text SHALL NOT hold a key or a connection detail.

#### Scenario: A rename is written

- **WHEN** an admin renames the source "sales_Q3" to "Sales Q4"
- **THEN** `GET /api/v1/runs?kind=settings` lists one new entry with the text "Renamed source sales_Q3 to Sales Q4", `sourceId` the source's id, `status` `ok`, and no dashboard

### Requirement: A rename leaves no other trace

Entries written earlier SHALL keep the name they were written with and SHALL NOT be rewritten. A call that changes only `currency`, sends the stored name or fails (`400`, `403`, `404`, a rolled-back transaction) SHALL write no rename entry. A rename SHALL NOT write a dashboard version.

#### Scenario: Older rows keep the old name

- **GIVEN** an entry "Added source sales_Q3 (CSV)" and a `replace` entry that names "sales_Q3"
- **WHEN** the source is renamed
- **THEN** both older entries read as before

#### Scenario: Nothing changed, nothing written

- **WHEN** a source is patched with `{ currency: "EUR" }`, or with its own name, or with an invalid name
- **THEN** no "Renamed source" entry is written

#### Scenario: No dashboard version

- **WHEN** a source used by three dashboards is renamed
- **THEN** none of the three gets a new version

### Requirement: A rekey run is recorded

A `paneloom rekey` run that changed or found unreadable at least one value SHALL write one `settings` entry with `text` "Credentials re-encrypted: <n> changed, <m> unreadable", `status` `ok` when none is unreadable and `failed` otherwise, the actor `actor_kind` `cli`, `actor_label` `cli` and no `actor_id` (like the job entries' `scheduler` label), no `sql`, no `params`. The entry SHALL hold no value, key or key id. A dry run and a run that changes nothing SHALL write none.

#### Scenario: A run and a rerun

- **WHEN** a rekey changes 3 values and is run again
- **THEN** `GET /api/v1/runs?kind=settings` lists one entry "Credentials re-encrypted: 3 changed, 0 unreadable" with status `ok`, actor kind and label `cli` and no actor id, and the rerun and a dry run added none

### Requirement: Reading the log by source

`GET /api/v1/runs` of "Reading the log" SHALL also take `sourceId=<uuid>` and answer only the entries with that source, combined with `dashboardId`, `kind`, `before` and `limit`. A value that is not a UUID is `400` `invalid_request` at `/sourceId`. An unknown or deleted source's id is not an error. The route stays `admin` only.

#### Scenario: One source

- **GIVEN** entries of two sources and one with no source
- **WHEN** `GET /api/v1/runs?sourceId=<first>` is sent
- **THEN** only the first source's entries are answered, its dashboards' queries included

#### Scenario: A bad value

- **WHEN** `GET /api/v1/runs?sourceId=abc` is sent
- **THEN** the answer is `400` `invalid_request` with the path `/sourceId`
