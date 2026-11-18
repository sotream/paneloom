## MODIFIED Requirements

### Requirement: Create and change an alert

`POST /api/v1/alerts` SHALL take `{ name, dashboardId, widgetId, condition, schedule, recipients?, webhookIds?, enabled?, forChecks?, cooldownMinutes?, renotifyMinutes?, onNoData?, measure?, point? }` (`measure` and `point` are for a line chart only, as `alerts` says: for a `KpiCard` each is `400` at its path; `measure` is the alias of a measure of the widget) and answer `201` with the alert. `name` is 1 to 80 characters that pass the catalog's `SAFE_TEXT` rule. `recipients` and `webhookIds` (at most 3 distinct ids of existing destinations; an unknown id is `400` at `/webhookIds/<i>`) SHALL together hold at least one channel (`400` at `/recipients` otherwise); a channel that is not available is `422` `channel_unavailable`. `dashboardId` and `widgetId` are checked as in `alerts` (`404` `dashboard_not_found`, `404` `widget_not_found`, `422` `not_alertable`). A `condition` or `schedule` that is invalid is `400` at its field's path. When the number of jobs is at `JOBS_MAX` the answer is `409` `jobs_limit`. `PATCH /alerts/{id}` SHALL take any of the keys above except `dashboardId` (which cannot change: `400` at `/dashboardId`, "Cannot be changed."), replace each key given as a whole, apply the same checks, and answer `200` with the alert; changing `widgetId` or `condition` resets the state (see `alerts`). `DELETE` SHALL answer `204` and delete the alert, its runs and its pending deliveries. A call that changes anything SHALL write one `job` audit entry. The alert's JSON SHALL hold: `id`, `name`, `enabled`, `disabledReason` (`null`, `manual` or `creator_token_revoked`), `dashboardId`, `widgetId`, `condition`, `measure` and `point` (when set), `schedule`, `forChecks`, `cooldownMinutes`, `renotifyMinutes`, `onNoData`, `recipients`, `webhookIds`, `state`, `stateSince`, `lastCheckedAt`, `lastValue` (a number or `null`), `lastErrorClass`, `nextRunAt`, `createdBy` (`{ kind, label }`, the label cut before an `@` as `publicLabel` does, never an id or an address), `createdAt`, `updatedAt`, and `warnings` (`[{ code: "channel_unavailable", channel }]` when a stored channel is not available now).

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
