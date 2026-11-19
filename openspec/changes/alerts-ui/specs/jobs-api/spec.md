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

**New in every run** of `GET /alerts/{id}/runs` and `GET /reports/{id}/runs`:

- `skipReason` (`missed` or `null`).
- `folded`: the number of slots the run stands for, 1 when none was folded.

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
- **THEN** `lastRun.status` is `skipped`, `lastRun.skipReason` is `missed`, and the run in the list has `skipReason` `missed` and its `folded` count

#### Scenario: usedBy follows visibility

- **GIVEN** a destination attached to two alerts on an open dashboard and one report on a restricted dashboard that editor E has no grant for
- **WHEN** E and an admin call `GET /webhooks`
- **THEN** E reads `usedBy { alerts: 2, reports: 0 }` and the admin reads `usedBy { alerts: 2, reports: 1 }`, and both answers are `200` with no job id in `usedBy`

#### Scenario: The refusal names its jobs

- **WHEN** an admin deletes that destination
- **THEN** the answer is `409` `webhook_in_use` with `jobIds` and `jobs` naming the two alerts and the report by id, kind and name

#### Scenario: Nothing is run

- **WHEN** `GET /alerts` and `GET /reports` are called for 100 jobs
- **THEN** no query reaches any user data source and no run slot or budget unit is spent
