# jobs-api Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

### Requirement: The routes

The API SHALL serve, under `/api/v1`: `GET` and `POST /alerts`; `GET`, `PATCH` and `DELETE /alerts/{id}`; `POST /alerts/{id}/run`; `POST /alerts/{id}/test`; `GET /alerts/{id}/runs`; the same seven for `/reports`; `GET` and `POST /webhooks`; `GET`, `PATCH` and `DELETE /webhooks/{id}`; `POST /webhooks/{id}/rotate`; `POST /webhooks/{id}/test`. Every other method on these paths SHALL answer `405` with `allow`. Bodies are JSON (at most 1 MiB, as every route; `415` and `413` as elsewhere), with only the documented keys (an unknown key is `400` at its path). An id that is not a UUID, is unknown, or belongs to a job on a dashboard the caller cannot see (`resource-access`) SHALL be `404` `alert_not_found`, `report_not_found` or `webhook_not_found`. Every route SHALL be in the OpenAPI document (`api/openapi.ts`), and the test that compares the document with the registered routes SHALL pass.

#### Scenario: The document

- **WHEN** `GET /api/v1/openapi.json` is read
- **THEN** every route above is in it with its methods, body keys and status codes, and the route-to-document test passes

#### Scenario: Unknown ids and methods

- **WHEN** `GET /alerts/not-a-uuid`, `GET /alerts/<unknown uuid>` and `PUT /alerts/<id>` are called
- **THEN** the answers are `404` `alert_not_found`, `404` `alert_not_found` and `405` with `allow`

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

### Requirement: Create and change a report

`POST /api/v1/reports` SHALL take `{ name, dashboardId, widgetIds?, schedule, timezone, recipients?, webhookIds?, enabled? }` and answer `201` with the report; `PATCH`, `DELETE`, the channel rule, the limits, the audit entry and the errors are those of the alert, with `422` `not_reportable` for a widget that is not a `KpiCard`. The report's JSON SHALL hold `id`, `name`, `enabled`, `disabledReason`, `dashboardId`, `widgetIds` (`null` when absent), `schedule`, `timezone`, `recipients`, `webhookIds`, `state` (`ok` or `error`), `stateSince`, `lastRunAt`, `lastStatus` (`ok`, `partial`, `error`, `skipped` or `null`), `lastErrorClass`, `nextRunAt` (an ISO instant, UTC), `createdBy`, `createdAt`, `updatedAt` and `warnings`.

#### Scenario: Create and read back

- **WHEN** an editor posts a weekly report with `timezone: "Europe/Kyiv"` and then gets it
- **THEN** `nextRunAt` is the next Monday 08:30 Kyiv time as a UTC instant, and `state` is `ok`

### Requirement: Webhook destinations

`POST /api/v1/webhooks` (`admin`) SHALL take `{ name, url }` and answer `201` with the destination and, once, `secret`. `PATCH /webhooks/{id}` (`admin`) SHALL take `name` and/or `url` (a new URL is checked and sealed again; the secret does not change) and answer `200`. `POST /webhooks/{id}/rotate` (`admin`) SHALL answer `200` with the destination and the new `secret`, once. `GET /webhooks` and `GET /webhooks/{id}` (`editor`) SHALL answer the destination as `webhook-channel` describes (never the URL or the secret). `DELETE` (`admin`) and `POST .../test` (`admin`) are as `webhook-channel` says. Every create, change, rotate, delete and test SHALL write one `job` or `notify` audit entry with the destination id and the names of the changed fields, never the URL, the host or the secret. A destination refused by the URL rules is `422` `webhook_blocked` with `reason`.

#### Scenario: An editor lists destinations

- **WHEN** an `editor` lists destinations and tries to create one
- **THEN** the list has ids, names, hosts and ports and no URL or secret, and the creation is `403`

#### Scenario: Rotate

- **WHEN** an admin rotates a secret
- **THEN** the answer holds a new `secret` that differs from the first, `previousSecretUntil` is 24 hours ahead, and a later `GET` shows no secret

### Requirement: Run now and test send

`POST /alerts/{id}/run` and `POST /reports/{id}/run` (`editor`) SHALL evaluate once, as the scheduler does, through the same code and `executeWidget`, and answer `200`: for an alert `{ status, value, formatted, conditionMet, errorClass? }`, for a report `{ status, items, subject, text }`, with `status` `ok`, `no_data`, `partial` or `error`. They SHALL NOT change the state or the counters, SHALL NOT queue or send a notice, and SHALL write a run record with `trigger` `manual` and the audit entry of the query (`alert` or `report`, text "Run now"). A failure of the query SHALL be `200` with `status` `error` and the error class, except a `429` of the run slots or the source budget, which SHALL pass through as `429` with `retry-after`. `POST /alerts/{id}/test` and `POST /reports/{id}/test` (`editor`) SHALL build a notice from the job's last data (the alert's present condition with the value read now through one run; the report's lines) marked `test: true` and carrying the event a real notice would carry (for an alert `alert.triggered` when the condition is met by the value read now, `alert.recovered` when it is not and `alert.error` when the read fails; for a report `report`), so a receiver sees the real shape: the webhook body's `type` is that event with `test: true`, and the subject of the email begins `[Test] ` (only `POST /webhooks/{id}/test` sends `type` `test`), send it once to every channel of the job without retries, synchronously, and answer `200 { results: [{ channel, target, status, class }] }` (one entry per destination and one per recipient, the recipient entry with `target` `null` and no address; `status` `sent`, `failed` or `blocked`), `200` even when a channel failed; they SHALL change no state and SHALL take the send units and the actor's job-action window. Both routes SHALL share `RATE_LIMIT_JOB_ACTIONS` per actor, checked before the body is read, and a call over it SHALL be `429` `rate_limited` with `retry-after`.

#### Scenario: A dry run changes nothing

- **GIVEN** an `ok` alert, `forChecks` 2, a met condition
- **WHEN** `POST /alerts/{id}/run` is called three times
- **THEN** each answer says `conditionMet: true`, the state stays `ok`, the counter stays 0, nothing is queued, and three `manual` runs are listed

#### Scenario: A test send

- **GIVEN** an alert with one email recipient and one destination
- **WHEN** `POST /alerts/{id}/test` is called
- **THEN** one `[Test]` message and one webhook of `type` `alert.triggered` with `test: true` go (the condition is met by the value read now), the answer lists both as `sent`, the state is unchanged, and two `notify` entries exist

#### Scenario: Limits

- **GIVEN** `RATE_LIMIT_JOB_ACTIONS=2`
- **WHEN** an actor calls run or test three times in a minute with a body that is not JSON on the third
- **THEN** the third is `429` with `retry-after` (not `400`), and another actor is not limited

### Requirement: Lists, state and history

`GET /alerts` and `GET /reports` (`editor`) SHALL answer `{ alerts: [...], next }` or `{ reports: [...], next }`, newest first by creation, paged like the other lists of the API (`GET /dashboards`, `GET /tokens`) by `limit` (1 to 200, default 50) and `offset` (an integer from 0; a bad value is `400` at its name), with `next` the `offset` of the next page or `null` on the last page (there is no `before`), and SHALL accept the filters `dashboardId`, `state` and `enabled` (`true` or `false`); a bad value is `400` at its name. `GET /alerts/{id}/runs` and `GET /reports/{id}/runs` SHALL answer `{ runs: [...], next }`, newest first, paged the same way, the last 100 runs of the job at most (older runs and their deliveries SHALL be deleted by the writer of a new run). A run SHALL hold `id`, `scheduledFor`, `startedAt`, `finishedAt`, `trigger` (`scheduled` or `manual`), `status`, `attempts`, `errorClass`, `dashboardVersion`, `traceId`, for an alert `value`, `conditionMet`, `stateBefore`, `stateAfter`, `suppressed`, for a report `items` (title, status, formatted value, bucket), and `deliveries`: `{ id, channel, target (a destination id for a webhook, `null` for email, where each recipient has a row of its own and none shows an address or a hash), event, status (`pending`, `sent`, `failed`, `blocked`, `dropped`), attempts, errorClass, sentAt }`. A run SHALL NOT hold an address, a URL, a row, SQL, a column name or an error message.

#### Scenario: Paging

- **GIVEN** 120 runs of one alert
- **WHEN** `GET /alerts/{id}/runs?limit=50` and then `offset=<next>` are called
- **THEN** the pages hold 50 and 50, newest first, with no overlap, and the store holds at most 100 runs of that alert after the next run is written

#### Scenario: A filter

- **WHEN** `GET /alerts?state=triggered&enabled=true` and `GET /alerts?state=bad` are called
- **THEN** the first lists the matching alerts and the second is `400` at `/state`

#### Scenario: History holds no secrets

- **GIVEN** the canaries of `notification-delivery`
- **WHEN** the runs of an alert are read
- **THEN** no canary is in any field

### Requirement: Jobs follow the access of their dashboard

This requirement extends the living `jobs-api` with `resource-access`. `POST /alerts` and `POST /reports` SHALL need `edit` on the dashboard of the body (a dashboard the caller cannot see is `404 dashboard_not_found`, one they can see below `edit` is `403 forbidden`), checked before `widget_not_found`, `not_alertable` and the configuration issues, and SHALL store the creator's groups and role as `resource-access` says. `GET`, `PATCH`, `DELETE`, `POST .../run`, `POST .../test` and `GET .../runs` of a job SHALL need `edit` on its dashboard, and for `POST .../run` and `POST .../test` it is the caller's own row that is checked: the route loads the dashboard with the caller's actor and `need: "edit"` and hands that authorized row to the reading; the creator's level is asked only by the scheduler's claim and by Test (`409` `access_lost`, `resource-access`). Run now SHALL still run as the job's service actor and its result goes only to the caller. Lists SHALL contain only jobs of dashboards the caller can see at `edit` (an `admin` sees all); the predicate SHALL be in the `SELECT` before `ORDER BY ... LIMIT/OFFSET`, so a page, `next` and any count of an unpaged list cannot tell a hidden job from none. A caller who holds only `view` on a dashboard SHALL see an empty job list for it (the dashboard is visible, a job at `edit` is not), and `GET /alerts?dashboardId=<that dashboard>` SHALL answer `{ alerts: [], next: null }`, as for a dashboard with no alerts. The scheduler's claim SHALL pause a job as `resource-access` says (`access_lost`). The value `access_lost` SHALL be added to the `disabledReason` values of the alert and the report (`null`, `manual`, `creator_token_revoked`, `access_lost`) wherever the living `jobs-api` lists them, and `docs/api.md` SHALL list it with its meaning (the creator no longer has the access to a restricted dashboard that a job needs). The job view SHALL NOT show the stored creator groups, role or any grant; `createdBy` is `{ kind, label }` only. The routes of webhook destinations are unchanged.

#### Scenario: Create without edit

- **GIVEN** an editor with `view` on a dashboard
- **WHEN** the editor posts an alert for one of its widgets
- **THEN** the answer is `403` `forbidden` and no job is stored

#### Scenario: The view

- **WHEN** an editor with `edit` creates a report and reads it
- **THEN** the view holds no group, no role of the creator and no grant

#### Scenario: Run now and Test use the caller's row

- **GIVEN** an alert on a restricted dashboard created by one editor, and a second editor with an `edit` grant
- **WHEN** the second editor calls `POST /alerts/{id}/run` and `POST /alerts/{id}/test`
- **THEN** both are authorized by the second editor's own grant (an editor with no grant gets `404` `alert_not_found` for both, one with `view` gets `403` `forbidden`)

#### Scenario: A view holder lists no jobs

- **GIVEN** a restricted dashboard with two alerts and an editor with `view` on it
- **WHEN** the editor lists `GET /alerts` and `GET /alerts?dashboardId=<its id>`, and reads the dashboard
- **THEN** the dashboard is readable, both lists are empty with `next: null`, and the same holds for `GET /reports`

#### Scenario: Hidden jobs do not move a page

- **GIVEN** 30 alerts, 20 of them on a restricted dashboard that the caller cannot see
- **WHEN** the caller lists with `limit=5` until `next` is null
- **THEN** exactly the 10 visible alerts are returned in pages of at most 5, and no page is short because of a hidden row

#### Scenario: The paused job in the API

- **GIVEN** an alert paused for `access_lost`
- **WHEN** it is read
- **THEN** `enabled` is false, `disabledReason` is `access_lost`, and `docs/api.md` lists the value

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

### Requirement: The alert view says when the quiet time held a trigger back

The alert view (`GET /alerts`, `GET /alerts/{id}`, and the answers of `POST` and `PATCH`) SHALL carry `heldByQuietTime`, a boolean that is never absent and never `null`. It SHALL be `true` exactly when all of these hold:

- the stored `state` is `triggered`;
- no `alert.triggered` notice was queued for the trigger that started this `triggered` state, because the quiet time (`cooldownMinutes`) suppressed it (the stored `notified_trigger` is false);
- no notice of any kind was queued since the alert entered this state: the stored `last_notice_at` is null or earlier than `state_since` (an `alert.still_triggered` reminder makes it `false`).

It SHALL be `false` in every other case: an alert that is `ok` or `error`, a trigger whose `alert.triggered` was queued, a held trigger after a reminder was queued, after the alert recovers, after a reset (a change of `widgetId`, `condition`, `measure` or `point`), and on a new alert. It does not depend on `enabled`: a paused alert keeps the value it had, and the screens show the pause reason instead.

The field SHALL be computed when the view is answered, from the columns `state`, `notified_trigger`, `last_notice_at` and `state_since` of `jobs`, which exist and which the scheduler already writes when it commits a fire. It SHALL add no column, no migration, no write, no route and no body key, and SHALL NOT run a query against a user data source. A body that sends `heldByQuietTime` SHALL be refused as any unknown key is (`400` at `/heldByQuietTime`). The report view and the runs lists are unchanged. The OpenAPI summary of the alert routes SHALL name the field, and `docs/api.md` SHALL describe it beside `failedChecks`.

#### Scenario: A trigger inside the quiet time

- **GIVEN** an alert with `forChecks` 1 and `cooldownMinutes` 60 whose value crosses the threshold up (an `alert.triggered` is queued), back down (an `alert.recovered` is queued) and up again within 20 minutes
- **WHEN** an editor reads the alert after the second crossing
- **THEN** `state` is `triggered` and `heldByQuietTime` is `true`

#### Scenario: A trigger that was sent

- **GIVEN** an alert that has not triggered before
- **WHEN** it triggers and an editor reads it
- **THEN** `state` is `triggered` and `heldByQuietTime` is `false`

#### Scenario: A reminder clears it

- **GIVEN** the held alert of the first scenario with `renotifyMinutes` 60
- **WHEN** it stays `triggered` until an `alert.still_triggered` notice is queued, and an editor reads it
- **THEN** `heldByQuietTime` is `false`

#### Scenario: Recovery and reset clear it

- **GIVEN** the held alert of the first scenario
- **WHEN** it recovers, or an editor changes its `condition`
- **THEN** `state` is `ok` and `heldByQuietTime` is `false`

#### Scenario: Not writable

- **WHEN** an editor sends `PATCH /alerts/{id}` with `{ "heldByQuietTime": false }`
- **THEN** the answer is `400` with an issue at `/heldByQuietTime`, and nothing is changed

#### Scenario: Every alert has it

- **WHEN** an editor lists alerts in the states `ok`, `triggered` and `error`
- **THEN** each alert of the answer has `heldByQuietTime` as a boolean

### Requirement: A delivery says what the receiver answered

This requirement extends "Lists, state and history" without restating it. A delivery in the runs lists (`GET /alerts/{id}/runs`, `GET /reports/{id}/runs`) SHALL also hold `httpStatus`: the HTTP status code (an integer from 100 to 599) of the receiver's answer to the delivery's last attempt, for a `webhook` delivery that got an answer; `null` for an `email` delivery, for an attempt that got no answer (a timeout, a network or TLS failure, a blocked address, a redirect that was not followed), for a delivery still `pending` with no attempt, and for every delivery written before this change. The sender SHALL store it in the internal store with the attempt's result, in the same `UPDATE` that stores `status`, `attempts` and `errorClass`. It SHALL be read-only: no body accepts it, and it holds no header, body or URL of the answer. One migration (the next free number) SHALL add the nullable column `deliveries.http_status` (`integer`, checked from 100 to 599), additive, with the fixture of the store before it as `internal-store` and `upgrade-test` require. Nothing is written to a user data source. The OpenAPI summary of the runs routes and `docs/api.md` SHALL name the field.

#### Scenario: A failed webhook

- **GIVEN** a receiver that answers `502` to every attempt of a delivery
- **WHEN** the runs of its alert are read
- **THEN** the delivery has `status` `failed`, `attempts` 3, `errorClass` `5xx` and `httpStatus` 502

#### Scenario: No answer

- **GIVEN** a receiver that never answers, and an email delivery
- **WHEN** the runs are read
- **THEN** the webhook delivery has `errorClass` `timeout` and `httpStatus` `null`, and the email delivery has `httpStatus` `null`

#### Scenario: Older rows

- **WHEN** the migration runs on the fixture of the store before it
- **THEN** it is applied, the old migrations keep their checksums, and every existing delivery reads `httpStatus` `null`

### Requirement: The report view names the misfire grace

This requirement extends "Read-only fields for the job screens" without restating it. The report view (`GET /reports`, `GET /reports/{id}`, and the answers of `POST` and `PATCH /reports`) SHALL hold `misfireGraceMinutes`: the integer value of `JOBS_MISFIRE_GRACE` the server runs with (0 to 1440, default 360), the lateness after which a missed slot is recorded `skipped` instead of being run (`job-scheduler`). It SHALL be read from the configuration when the view is answered, with no column, no migration and no write. A body that sends it SHALL be refused as any unknown key is (`400` at `/misfireGraceMinutes`). The OpenAPI summary of the report routes and `docs/api.md` SHALL name it.

#### Scenario: The default

- **GIVEN** `JOBS_MISFIRE_GRACE` is not set
- **WHEN** a report is read
- **THEN** its view holds `misfireGraceMinutes` 360

#### Scenario: Another setting

- **GIVEN** `JOBS_MISFIRE_GRACE=90`
- **WHEN** a report is read
- **THEN** its view holds `misfireGraceMinutes` 90

#### Scenario: Read-only

- **WHEN** `PATCH /reports/{id}` sends `{ "misfireGraceMinutes": 10 }`
- **THEN** the answer is `400` at `/misfireGraceMinutes` and nothing changes

### Requirement: Job counts for the delete dialogs

`GET /api/v1/dashboards/{id}/job-counts` SHALL answer `{ alerts, reports }`, the numbers of alerts and of reports of that dashboard, and `GET /api/v1/sources/{id}/job-counts` SHALL answer the same sums over all dashboards of the source. The dashboard route SHALL need `edit` on the dashboard, the check of `DELETE /dashboards/{id}` (a dashboard the caller cannot see is `404`, one they see below `edit` is `403`); the source route SHALL need `admin`, the check of `DELETE /sources/{id}`. Both SHALL count enabled and disabled jobs of any state, count with the visibility predicate of `GET /alerts` and `GET /reports` (`resource-access`), change nothing and write no audit row. Every other method SHALL answer `405` with `allow`. Both routes SHALL be in `GET /api/v1/openapi.json`.

#### Scenario: A dashboard with jobs

- **GIVEN** a dashboard with 2 alerts (one disabled) and 1 report
- **WHEN** an editor with `edit` calls `GET /dashboards/{id}/job-counts`
- **THEN** the answer is `{ "alerts": 2, "reports": 1 }`

#### Scenario: A source

- **GIVEN** a source with two dashboards, one with 1 alert and the other with 1 alert and 1 report
- **WHEN** an admin calls `GET /sources/{id}/job-counts`
- **THEN** the answer is `{ "alerts": 2, "reports": 1 }`

#### Scenario: No access

- **WHEN** a person with `view` on a dashboard calls its route, or an editor calls the source route
- **THEN** the answers are `403`, and nothing about the jobs is in them

#### Scenario: A dashboard the caller cannot see

- **WHEN** an editor with no grant on a restricted dashboard calls its route
- **THEN** the answer is `404` `dashboard_not_found`
