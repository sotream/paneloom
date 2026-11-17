## ADDED Requirements

### Requirement: Scheduler, alert and notification series

`/metrics` SHALL expose `paneloom_job_runs_total{kind,status}` (`kind` `alert` or `report`; `status` `ok`, `no_data`, `partial`, `error`, `skipped`; one count per finished scheduled run, not per attempt, not for a manual run), `paneloom_alert_transitions_total{to}` (`triggered`, `ok`, `error`), `paneloom_notifications_total{channel,status}` (`channel` `email` or `webhook`; `status` `sent`, `retry`, `failed`, `blocked`, `dropped`, `suppressed`; one count per attempt outcome, `suppressed` for a notice the cooldown held back), `paneloom_scheduler_claims_total{result}` (`claimed`, `takeover`: a job whose previous lease had expired, `lost`: a lease lost before the commit) and the gauge `paneloom_scheduler_lag_seconds` (how late the most overdue due job was at the last tick, `0` when none is due). `paneloom_rate_limited_total` SHALL accept `limit="job_action"`, `paneloom_budget_rejected_total` SHALL accept `budget` `notify_email`, `notify_email_recipient` and `notify_webhook`. The audit kinds `alert` and `report` SHALL count in `paneloom_runs_total{kind}` and in `paneloom_source_queries_total` as `run` and `export` do; the kinds `notify` and `job` SHALL NOT count in `paneloom_runs_total`. Every label value SHALL come from a fixed set (anything else is `other`); no id, address, URL, name or text SHALL be a label.

#### Scenario: Series exist at zero

- **WHEN** `/metrics` is read on a fresh start
- **THEN** the series above are present, and no label value is outside its set

#### Scenario: Counting

- **WHEN** one alert fires (`ok`), one report is skipped, a webhook delivery is retried once and then sent
- **THEN** `job_runs_total{kind="alert",status="ok"}` and `{kind="report",status="skipped"}` are 1 each, `notifications_total{channel="webhook",status="retry"}` is 1 and `status="sent"` is 1

#### Scenario: Lag

- **GIVEN** a due job that no replica can claim (all at their concurrency)
- **WHEN** the gauge is read after 60 seconds
- **THEN** it is at least 60

### Requirement: Alert rules for the scheduler

`deploy/monitoring/paneloom.rules.yaml` SHALL gain `PaneloomSchedulerLate` (`paneloom_scheduler_lag_seconds` above 300 on any replica for 10 minutes; ticket) and `PaneloomNotificationsFailing` (an increase of `paneloom_notifications_total{status="failed"}` above 0 over 1 hour; ticket), with entries in the runbook of `docs/operations.md`; `promtool check rules` and the test that every `paneloom_` series a rule names is rendered by the code SHALL pass.

#### Scenario: The rules file

- **WHEN** the rules file is checked
- **THEN** it passes `promtool`, and every series it names is rendered
