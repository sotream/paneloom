## MODIFIED Requirements

### Requirement: Create and change an alert

`POST /api/v1/alerts` SHALL take `{ name, dashboardId, widgetId, condition, schedule, recipients?, webhookIds?, enabled?, forChecks?, cooldownMinutes?, renotifyMinutes?, onNoData?, measure?, point? }` (`measure` and `point` are for a line chart only, as `alerts` says: for a `KpiCard` each is `400` at its path; `measure` is the alias of a measure of the widget) and answer `201` with the alert. `name` is 1 to 80 characters that pass the catalog's `SAFE_TEXT` rule. `recipients` and `webhookIds` (at most 3 distinct ids of existing destinations; an unknown id is `400` at `/webhookIds/<i>`) SHALL together hold at least one channel (`400` at `/recipients` otherwise); a channel that is not available is `422` `channel_unavailable`. `dashboardId` and `widgetId` are checked as in `alerts` (`404` `dashboard_not_found`, `404` `widget_not_found`, `422` `not_alertable`). A `condition` or `schedule` that is invalid is `400` at its field's path. When the number of jobs is at `JOBS_MAX` the answer is `409` `jobs_limit`. `PATCH /alerts/{id}` SHALL take any of the keys above except `dashboardId` (which cannot change: `400` at `/dashboardId`, "Cannot be changed."), replace each key given as a whole, apply the same checks, and answer `200` with the alert; changing `widgetId`, `condition`, `measure` or `point` resets the state (see `alerts`). `DELETE` SHALL answer `204` and delete the alert, its runs and its pending deliveries. A call that changes anything SHALL write one `job` audit entry. The alert's JSON SHALL hold: `id`, `name`, `enabled`, `disabledReason` (`null`, `manual`, `creator_token_revoked`, `access_lost` or `invalid_schedule`: `access_lost` when the claim finds that the creator lost `edit` on the dashboard, `invalid_schedule` when the scheduler cannot read the stored schedule), `dashboardId`, `widgetId`, `condition`, `measure` and `point` (when set), `schedule`, `forChecks`, `cooldownMinutes`, `renotifyMinutes`, `onNoData`, `recipients`, `webhookIds`, `state`, `stateSince`, `lastCheckedAt`, `lastValue` (a number or `null`), `lastErrorClass`, `nextRunAt`, `createdBy` (`{ kind, label }`, the label cut before an `@` as `publicLabel` does, never an id or an address), `createdAt`, `updatedAt`, and `warnings` (`[{ code: "channel_unavailable", channel }]` when a stored channel is not available now).

#### Scenario: Create

- **GIVEN** a dashboard with a `KpiCard` `kpi1` and SMTP configured
- **WHEN** an editor posts `{ "name": "Orders low", "dashboardId": "<id>", "widgetId": "kpi1", "condition": { "operator": "lt", "threshold": 100 }, "schedule": { "everyMinutes": 15 }, "recipients": ["ops@example.test"] }`
- **THEN** the answer is `201`, `state` is `ok`, `enabled` is true, `forChecks` 1, `cooldownMinutes` 60, `renotifyMinutes` 0, `onNoData` `error`, `nextRunAt` is set, one `job` audit entry exists, and its text names no address

#### Scenario: Validation

- **WHEN** the body has no channel, a `widgetId` that is a bar chart, `everyMinutes` 2, an unknown key `x`, a `name` with a line break, and 11 recipients (each in its own call)
- **THEN** the answers are `400` at `/recipients`, `422` `not_alertable`, `400` at `/schedule/everyMinutes`, `400` at `/x`, `400` at `/name`, `400` at `/recipients`

#### Scenario: A viewer

- **WHEN** a `viewer` posts, reads or deletes an alert
- **THEN** each is `403` `forbidden` and nothing is stored

#### Scenario: Delete

- **WHEN** an alert with runs and a pending delivery is deleted
- **THEN** the answer is `204`, and its runs and deliveries are gone

#### Scenario: A reset by measure or point

- **GIVEN** a `triggered` alert on a line chart
- **WHEN** `PATCH /alerts/{id}` changes only `point`, and then another changes only `measure`
- **THEN** after each the state is `ok` with a new `stateSince`, no notice is queued, and the audit text ends with "; state reset"

#### Scenario: The fourth pause reason

- **GIVEN** an alert whose stored schedule the scheduler cannot read
- **WHEN** the scheduler claims it and the alert is read
- **THEN** `enabled` is false and `disabledReason` is `invalid_schedule`

## ADDED Requirements

### Requirement: Read-only fields for the job screens

This requirement extends "Create and change an alert", "Create and change a report", "Webhook destinations" and "Lists, state and history" of the living `jobs-api` with fields that are **new**. Every field the living requirements name stays as it is (**existing**). The new fields are computed when a view is answered, from columns and rows that exist. They add no route, no method, no body key, no migration and no write, and they SHALL NOT run a query against a user data source. The per-resource-access rules are unchanged: a job on a dashboard the caller cannot see at `edit` is not in a list and answers the unknown-id `404` (`alert_not_found`, `report_not_found`); a level that is too low answers `403` `forbidden`. A new field SHALL NOT hold an address, a URL, a secret, SQL, a column name, a row, an error message, a group or a role.

**New in the alert view** (`GET /alerts`, `GET /alerts/{id}`, and the answers of `POST` and `PATCH`):

- `failedChecks`: an integer from 0, the failed fires in a row (the stored `failures`). It is 0 after a successful check or a reset.
- `dashboardTitle`: the title of the job's dashboard.
- `widget`: `{ title, component, display }` of the alert's widget in the dashboard's current version, or `null` when the widget is gone. `title` is the widget's title or `null`. `display` is `{ format, decimals, unit, currency }`: the widget's `format` (or a line chart's `yFormat`), `number` when unset; `decimals` and `unit` as set or `null`; `currency` is the source's currency or `null`.

**New in the report view** (`GET /reports`, `GET /reports/{id}`, `POST`, `PATCH`):

- `dashboardTitle`.
- `cards`: the number of KPI cards the report would send now. With `widgetIds`, those of its ids that are still `KpiCard`s of the current version; with `widgetIds: null`, every `KpiCard` of the current version.
- `lastRun`: from the newest run with `trigger` `scheduled`, or `null` when there is none. It is `{ status, scheduledFor, finishedAt, cards, skipReason }`:
  - `status` is `ok`, `partial`, `error` or `skipped`.
  - `cards` is `{ ok, noData, unavailable }` from the run's outcome, or `null` when the run read no card (an `error` or `skipped` run).
  - `skipReason` is `missed` for a slot skipped by the misfire rule, otherwise `null`.

The runs lists (`GET /alerts/{id}/runs`, `GET /reports/{id}/runs`) are unchanged by this change; a skip reason and a fold count there wait with run history.

**New in the destination view** (`GET /webhooks`, `GET /webhooks/{id}`, and the answers of `POST`, `PATCH` and `rotate`):

- `usedBy`: `{ alerts, reports }`, the numbers of jobs of each kind attached to the destination **that the caller can see at `edit`**, through the same predicate that filters `GET /alerts` and `GET /reports`. An `admin` sees every job, so an admin's counts are complete. An editor's counts leave out the jobs of dashboards hidden from them, so a count never tells that a hidden job exists. `usedBy` SHALL NOT hold a job id or a name.

**New in the `409` `webhook_in_use` refusal** of `DELETE /webhooks/{id}` (`admin` only):

- `jobs`: `[{ id, kind, name }]` beside the existing `jobIds`, in the same order.

The OpenAPI document SHALL name the new fields, and `docs/api.md` SHALL describe them and the `usedBy` rule.

#### Scenario: Failed checks

- **GIVEN** an alert whose source is down for three fires in a row
- **WHEN** an editor reads it
- **THEN** `state` is `error`, `lastErrorClass` is `source_unreachable` and `failedChecks` is 3; after the next successful check `failedChecks` is 0

#### Scenario: Titles and display

- **GIVEN** an alert on a percent KPI card titled "Refund rate" of the dashboard "Shop sales"
- **WHEN** `GET /alerts` is called
- **THEN** the alert has `dashboardTitle` "Shop sales" and `widget { title: "Refund rate", component: "KpiCard", display { format: "percent", … } }`; after the card is deleted from the dashboard, `widget` is `null`

#### Scenario: The last run of a report

- **GIVEN** a report of 12 cards whose last scheduled run was `partial` with 11 read and one unavailable, and a manual run after it
- **WHEN** the report is read
- **THEN** `cards` is 12 and `lastRun` is that scheduled run with `cards { ok: 11, noData: 0, unavailable: 1 }` and `skipReason` `null`; the manual run is not `lastRun`

#### Scenario: A missed slot

- **GIVEN** the service was down past the grace period over a report's slot
- **WHEN** the report and its runs are read after it starts again
- **THEN** `lastRun.status` is `skipped`, `lastRun.skipReason` is `missed` and `lastRun.cards` is `null`, and the runs list has the same fields as before this change

#### Scenario: usedBy follows visibility

- **GIVEN** a destination attached to two alerts on an open dashboard and one report on a restricted dashboard that editor E has no grant for
- **WHEN** E and an admin call `GET /webhooks`
- **THEN** E reads `usedBy { alerts: 2, reports: 0 }` and the admin reads `usedBy { alerts: 2, reports: 1 }`, and both answers are `200` with no job id in `usedBy`

#### Scenario: usedBy on one destination

- **WHEN** E and the admin call `GET /webhooks/{id}` for that destination
- **THEN** E reads `usedBy { alerts: 2, reports: 0 }` and the admin `usedBy { alerts: 2, reports: 1 }`, the same as in the list

#### Scenario: A view grant counts nothing

- **GIVEN** a destination attached to one alert on a restricted dashboard where editor V holds only a `view` grant
- **WHEN** V calls `GET /webhooks` and `GET /webhooks/{id}`
- **THEN** both answer `200` with `usedBy { alerts: 0, reports: 0 }`, and `GET /alerts/{that alert id}` for V is `403` `forbidden` as before

#### Scenario: The refusal names its jobs

- **WHEN** an admin deletes that destination
- **THEN** the answer is `409` `webhook_in_use` with `jobIds` and `jobs` naming the two alerts and the report by id, kind and name

#### Scenario: Nothing is run

- **GIVEN** 100 jobs on one PostgreSQL source, with the source's statement log on and its budget counter read
- **WHEN** `GET /alerts`, `GET /reports`, `GET /alerts/{id}`, `GET /reports/{id}` and `GET /webhooks` are called
- **THEN** the source's statement log has no new statement, the budget counter and `paneloom_job_runs_total` are unchanged, and no run is stored
