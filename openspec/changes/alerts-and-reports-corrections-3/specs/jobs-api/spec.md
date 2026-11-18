## MODIFIED Requirements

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
