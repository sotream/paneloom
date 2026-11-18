# notification-delivery Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

### Requirement: A notice holds only what the widget shows

Every message an alert or a report sends, by any channel, SHALL be rendered from one typed `Notice` built by the evaluator: `{ event, job: { id, kind, name }, dashboard: { id, title }, items: [{ title, status, value, formatted, bucket? }], alert?: { operator, threshold, state, previousState }, test }`, where `status` is `ok`, `no_data` or `unavailable` (with a fixed class), `value` is a finite number or `null`, `formatted` is the text of the value, and `bucket` is the ISO date of a time bucket. A channel renderer SHALL take a `Notice` and nothing else. A notice SHALL NOT contain a row, a column value that is not the one measure read, a category or dimension value other than a time bucket, a column name, SQL, query parameters, a sample value, an error message, a source name or address, or the id of a source. A result that is not the number of a `KpiCard` or `LineChart` measure SHALL NOT produce a notice (see `alerts`, `scheduled-reports`). Audit entries of kind `alert` and `report` are the exception to the rule on SQL and parameters: they hold `sql` and `params` as an entry of kind `run` does (`audit-log`), for the reader of the audit log; a notice, a message, a webhook body, an answer, a run record and a log line never do. A column hidden by Settings or by the default pattern SHALL never reach a notice: the run is refused before any value exists (`column_hidden`) and the job reports that class. The PERSONAL name pattern SHALL NOT block a numeric aggregate (it governs only what goes to a model); the hidden-column rule is the one that applies.

#### Scenario: Canaries

- **GIVEN** a source whose rows hold `CANARY-ROW` in a text column and `CANARY-HIDDEN` in a hidden column, an alert and a report on KPI cards over it, and a recipient and a webhook
- **WHEN** both fire and every message, webhook body, answer, run record and log line is read, and the audit entries of the two jobs
- **THEN** no message, webhook body, answer, run record or log line contains `CANARY-ROW`, `CANARY-HIDDEN`, SQL text, a parameter, the source's host or name; the audit entries of kind `alert` and `report` may hold `sql` and `params` as a run entry holds them (`audit-log`), and hold no row, no value of a hidden column, no source host or name

#### Scenario: A hidden column

- **GIVEN** an alert whose measure is `sum(salary_hidden)` and `salary_hidden` is in `redactColumns`
- **WHEN** it fires
- **THEN** the run is `error` with class `column_hidden`, no number is computed, and the notice that goes out (after three failed fires) names the class and no column

#### Scenario: A personal-looking measure

- **GIVEN** a `KpiCard` over `count_distinct(email)` and `email` is not hidden
- **WHEN** an alert on it fires
- **THEN** the number is sent (PERSONAL does not block an aggregate); with `email` in `redactColumns` the run is refused as above

#### Scenario: Renderers see only a notice

- **WHEN** the renderers of the email and the webhook are called with a `Notice` object that has an extra field `rows`
- **THEN** their output does not contain it (the type has no such field and the renderers read named fields only)

### Requirement: A transactional outbox

A fire SHALL write its state change, its run record and one `deliveries` row for each channel target of the notices it queues in one transaction, fenced by the lease (see `job-scheduler`). There SHALL be one delivery row per destination for a webhook and one per recipient for email (its `target` is the SHA-256 hash of the lower-cased address, never the address; the sender resolves it against the job's recipients at send time, and a recipient removed meanwhile ends `dropped`). Delivery rows SHALL be sent after that transaction by a claim of their own (a lease, `FOR UPDATE SKIP LOCKED`), by any replica. The delivery's `id` (a UUID) SHALL be the dedupe key, SHALL be created with the row and SHALL NOT change between attempts. `(run, target)` SHALL be unique, so a slot's evaluation, repeated after a lost lease, cannot create a second delivery. A delivery SHALL be at least once: after a crash between a message leaving and the row being marked `sent`, the same delivery SHALL be sent again with the same id, and the webhook `X-Paneloom-Delivery` header and the email `Message-ID` SHALL carry it.

#### Scenario: Crash after the send

- **GIVEN** a delivery whose webhook request was answered `200` and a replica that dies before it marks the row `sent`
- **WHEN** the lease ends and another replica claims the delivery
- **THEN** a second request is sent with the same `X-Paneloom-Delivery` and the same body, and the row ends `sent` with `attempts` 2

#### Scenario: Atomic with the state

- **GIVEN** a fire whose commit fails after the evaluation
- **WHEN** the slot is worked again
- **THEN** the alert's state is the one before the failed commit, and exactly one delivery is created by the successful commit

### Requirement: Retries of a delivery

A delivery SHALL be tried at most 5 times, 1 minute, 5 minutes, 30 minutes and 2 hours after the previous attempt. A failure that is permanent SHALL end the delivery at once with status `failed`: for a webhook a `4xx` other than 408 and 429, any `3xx`, a certificate or TLS failure, a `blocked` refusal; for email an SMTP `5xx` reply, a refused recipient, a recipient outside the domain allowlist. Other failures (timeout, connection error, `408`, `429`, `5xx`, an SMTP `4xx`, a send budget that is spent) SHALL be retried. A delivery that is older than 24 hours SHALL end as `dropped` (class `stale`). A job, a destination or a channel that no longer exists SHALL end its delivery as `dropped`. Each final outcome SHALL write one `notify` audit entry and increment `paneloom_notifications_total`. A failed delivery SHALL NOT change the alert's state.

#### Scenario: Backoff

- **GIVEN** a webhook that answers `503` five times
- **WHEN** the delivery is tried
- **THEN** it is tried 5 times at the stated intervals, ends `failed` with class `5xx`, and one `notify` entry with status `failed` is written

#### Scenario: A permanent refusal

- **GIVEN** a webhook that answers `410`
- **WHEN** the delivery is tried
- **THEN** it is tried once and ends `failed` with class `4xx`

### Requirement: Send limits

Before each attempt the sender SHALL take one unit of each limit that applies, from the shared budgets, **failing closed** (a budget that cannot be counted refuses the send): `NOTIFY_EMAIL_PER_HOUR` (default 100) over all email, `NOTIFY_EMAIL_PER_RECIPIENT_DAY` (default 20) per recipient (the key is a SHA-256 hash of the lower-cased address, never the address), and `NOTIFY_WEBHOOK_PER_HOUR` (default 120) per destination; `0` turns a limit off. A refused unit SHALL make the attempt `blocked` (class `limit`), counted in `paneloom_budget_rejected_total` and retried by the schedule above. A test send SHALL take the same units.

#### Scenario: A mail bomb

- **GIVEN** `NOTIFY_EMAIL_PER_RECIPIENT_DAY=3` and four alerts that all trigger and mail one address
- **WHEN** their notices are sent
- **THEN** three messages go, the fourth delivery is `blocked` with class `limit` and is retried later, and the `usage` table holds no address

#### Scenario: Budget unavailable

- **GIVEN** a store connection failure while the unit is counted
- **WHEN** a send is attempted
- **THEN** it is not sent, the attempt is `blocked`, and it is retried

### Requirement: Logs hold no content

The log lines of the scheduler, the evaluator and the senders SHALL carry ids (job, run, delivery, destination), counts, states, status classes and durations only. They SHALL NOT carry a recipient address, a webhook URL, host, header or body, a secret, an SMTP credential, a job name or title, a value, or the text of an upstream error. A failure SHALL be logged by its class.

#### Scenario: Log canaries

- **GIVEN** a recipient `canary@example.test`, a webhook path `/hook/CANARY-PATH`, a job named `CANARY-NAME` and an SMTP password `CANARY-SMTP`
- **WHEN** jobs fire, deliveries succeed and fail, a webhook is blocked and the process runs at `LOG_LEVEL=trace`
- **THEN** no log line, audit entry or metric contains a canary
