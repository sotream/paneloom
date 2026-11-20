## ADDED Requirements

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
