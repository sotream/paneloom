## ADDED Requirements

### Requirement: A delivery says what the receiver answered

This requirement extends "Lists, state and history" without restating it. A delivery in the runs lists (`GET /alerts/{id}/runs`, `GET /reports/{id}/runs`) SHALL also hold `httpStatus`: the HTTP status code (an integer from 100 to 599) of the receiver's answer to the delivery's last attempt, for a `webhook` delivery that got an answer; `null` for an `email` delivery, for an attempt that got no answer (a timeout, a network or TLS failure, a blocked address, a redirect that was not followed), for a delivery still `pending` with no attempt, and for every delivery written before this change. The sender SHALL store it in the internal store with the attempt's result, in the same `UPDATE` that stores `status`, `attempts` and `errorClass`. It SHALL be read-only: no body accepts it, and it holds no header, body or URL of the answer. One migration (the next free number) SHALL add the nullable column `deliveries.http_status` (`integer`, checked from 100 to 599), additive, with the fixture of the store before it as `internal-store` and `upgrade-test` require. Nothing is written to a user data source. The OpenAPI summary of the runs routes and `docs/api.md` SHALL name the field.

#### Scenario: A failed webhook

- **GIVEN** a receiver that answers `502` to all three attempts of a delivery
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
