## ADDED Requirements

### Requirement: Limits on job actions and on sends

The service SHALL limit "run now" and "test send" (the routes `POST /api/v1/alerts/{id}/run`, `.../test`, `POST /api/v1/reports/{id}/run`, `.../test` and `POST /api/v1/webhooks/{id}/test`) per actor with one sliding one-minute window, `RATE_LIMIT_JOB_ACTIONS` (default 10, an integer from 0 to 100000, `0` off, another value a configuration error naming the variable), per replica and in addition to `RATE_LIMIT_REQUESTS`. A call over the limit SHALL be refused with `429` `{"error":"rate_limited"}` and `retry-after` before the body is read and before any store or source access, and counted as `paneloom_rate_limited_total{limit="job_action"}`. The send limits `NOTIFY_EMAIL_PER_HOUR`, `NOTIFY_EMAIL_PER_RECIPIENT_DAY` and `NOTIFY_WEBHOOK_PER_HOUR` SHALL be shared by all replicas through the budgets of the internal store, rolling windows of one hour, 24 hours and one hour, and SHALL fail closed (see `notification-delivery`); a refusal is counted as `paneloom_budget_rejected_total{budget="notify_email" | "notify_email_recipient" | "notify_webhook"}`. A fire's queries SHALL take the run slots and the source budget of the run path as a person's run does.

#### Scenario: Over the window

- **GIVEN** `RATE_LIMIT_JOB_ACTIONS=2`
- **WHEN** one actor calls `POST /alerts/{id}/run` three times within a minute and also reads `GET /alerts`
- **THEN** the third is `429` with `retry-after` and the read succeeds; another actor is not limited; after the window (test clock) a call succeeds

#### Scenario: Shared by replicas

- **GIVEN** `NOTIFY_WEBHOOK_PER_HOUR=2` and two replicas sending to one destination
- **WHEN** three deliveries are sent, whichever replica sends them
- **THEN** two are sent and the third is `blocked` with class `limit`

#### Scenario: Bad value

- **WHEN** `RATE_LIMIT_JOB_ACTIONS=-1` or `NOTIFY_EMAIL_PER_HOUR=abc` is set
- **THEN** the start fails with a configuration error naming the variable
