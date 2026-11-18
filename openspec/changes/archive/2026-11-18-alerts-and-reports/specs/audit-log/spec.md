## ADDED Requirements

### Requirement: Jobs and notifications are recorded

The audit log SHALL have four new kinds. `alert` and `report`: the query of one fire or one "run now" of a job, written by the run path (`executeWidget`) with the job's service actor (`actor_id` `job:<job id>`, `actor_kind` `job`, `actor_label` `scheduler`), the widget's and dashboard's ids, the source id, `sql` and `params` as a `run` entry holds them, and a `status` of the run path (`ok`, `rejected`, `timeout`, `unreachable`, `refused`); a run now has the text "Run now". `notify`: one entry for every delivery that reaches a final outcome (`ok` sent, `failed`, `blocked`, `dropped`) and one for every test send, with the job's dashboard and widget ids, no source id, and `text` "<channel> <event>: <class>, attempt <n>" (`test` for a test send); it SHALL NOT hold an address, a URL, a host, a header, a body, a secret or a job name. `job`: one entry for each creation, change, deletion, pause or resume (`enabled`), state reset, destination creation, change, rotation and deletion, written with the acting person's actor, with `text` naming the kind, the job's or destination's id and the names of the fields that changed ("Updated alert <id>: schedule, recipients; state reset"), never a value or an address. If writing an entry fails the answer SHALL NOT change and the failure is logged without content. `GET /api/v1/runs?kind=` SHALL accept the four kinds, and the answer for an unknown kind SHALL read "Must be generate, edit, run, delete, chat, replace, export, alert, report, notify or job."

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
