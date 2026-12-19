# metrics Specification

## Purpose
TBD - created by archiving change add-limits-and-metrics. Update Purpose after archive.

## Requirements

### Requirement: Endpoint

`METRICS_PORT` (1 to 65535, must differ from `PORT`; unset means off) SHALL start a second HTTP listener, bound to `METRICS_HOST` (default `HOST`), that serves only `GET /metrics` in the Prometheus text exposition format (`text/plain; version=0.0.4`); every other path or method on it SHALL be `404` or `405`. The main port SHALL NOT serve `/metrics`. The metrics listener SHALL need no credential and SHALL stop with the service on shutdown. The documentation SHALL say the port must be reachable only inside the network, and the Kubernetes manifests and Compose SHALL NOT publish it outside the cluster or host.

#### Scenario: Off by default

- **WHEN** the service starts without `METRICS_PORT`
- **THEN** no second port is open and `GET /metrics` on the main port is `404` `{"error":"not_found"}`

#### Scenario: On

- **GIVEN** `METRICS_PORT=9464`
- **WHEN** `GET /metrics` is sent to that port after some requests
- **THEN** the answer is `200` in the text format and contains `paneloom_http_requests_total` and `paneloom_build_info`

#### Scenario: Same port

- **WHEN** `METRICS_PORT` equals `PORT`
- **THEN** the start fails with a configuration error naming `METRICS_PORT`

### Requirement: Series and labels

The endpoint SHALL expose: `paneloom_http_requests_total{method,route,status_class}`, `paneloom_http_request_duration_seconds{method,route}` (histogram, buckets 0.005 to 30 seconds), `paneloom_runs_total{kind,status}`, `paneloom_run_duration_seconds{kind}`, `paneloom_model_tokens_total{direction}` (`input` or `output`), `paneloom_source_queries_total{status}`, `paneloom_rate_limited_total{limit}`, `paneloom_budget_rejected_total{budget}`, `paneloom_store_pool{state}` (`total`, `idle`, `waiting`), `paneloom_build_info{version}`, and gauges for event loop lag and resident memory. Label values SHALL come from fixed sets: `route` is the route template (an unmatched path is `unmatched`), `status_class` is `2xx` to `5xx`, `kind` and `status` are those of the audit log. No actor, source, dashboard, widget, request text, SQL, error message or client address SHALL be a label value or appear anywhere in the output.

#### Scenario: Bounded series

- **WHEN** 200 requests with distinct random paths, ids, query strings and tokens are sent, and `/metrics` is read before and after
- **THEN** the set of series names and label sets is the same, with larger counts

#### Scenario: Nothing sensitive

- **GIVEN** requests carrying `CANARY-TOKEN`, `CANARY-REQUEST` in a generation text and `CANARY-SQL` in a widget
- **WHEN** `/metrics` is read
- **THEN** its text contains none of them and no IP address

#### Scenario: Counts are right

- **WHEN** a generation (2 model calls reporting 100 and 40 tokens in and out), a run that succeeds and a run refused by budget are done
- **THEN** `paneloom_model_tokens_total{direction="input"}` and `{direction="output"}` have increased by the reported amounts, `paneloom_runs_total{kind="run",status="ok"}` by 1 and `paneloom_budget_rejected_total{budget="source_queries"}` by 1

### Requirement: Cost guard series

The endpoint SHALL expose `paneloom_query_guard_total{result}` with the fixed values `passed`, `refused`, `refused_extra` and `unavailable` (anything else is `other`), counted for every guarded statement of a widget run: `passed` when the estimate was within the limits, `refused` when the run's own query was refused, `refused_extra` when an extra aggregate was, `unavailable` when the estimate could not be read and the query ran. `refused` SHALL be a value of the `status` label of `paneloom_runs_total` (kind `run`) and of `paneloom_source_queries_total`. No number, source, dashboard, widget, table, index, plan, SQL or actor SHALL be a label or appear in the output. With both limits at `0` the series SHALL stay at its initial value.

#### Scenario: Counts are right

- **WHEN** a run that passes, a run that is refused, a run with a refused extra and a run whose estimate cannot be read are done
- **THEN** `paneloom_query_guard_total{result="passed"}`, `{result="refused"}`, `{result="refused_extra"}` and `{result="unavailable"}` have increased by the right amounts (the passed run also counts its passed extras), `paneloom_runs_total{kind="run",status="refused"}` by 1 and `paneloom_source_queries_total{status="refused"}` by 1

#### Scenario: Nothing sensitive

- **GIVEN** a refused run over a table named `CANARY-TABLE`
- **WHEN** `/metrics` is read
- **THEN** its text does not contain `CANARY-TABLE`, a plan node or a number of the estimate

### Requirement: Exports in the series

An audit entry of kind `export` SHALL be counted in `paneloom_runs_total{kind="export",status}` and `paneloom_run_duration_seconds{kind="export"}` (`export` is a value of the fixed `kind` set), and an export SHALL also increment `paneloom_source_queries_total{status}` like a run, because it queries the source. `export` SHALL be a value of the fixed set of the `limit` label of `paneloom_rate_limited_total`. No new series name SHALL be added and no label SHALL carry a title, a file name or a format.

#### Scenario: Counted

- **WHEN** an export succeeds and another is refused by `RATE_LIMIT_EXPORT`
- **THEN** `/metrics` shows `paneloom_runs_total{kind="export",status="ok"} 1`, a source query with `status="ok"`, and `paneloom_rate_limited_total{limit="export"} 1`

#### Scenario: Bounded series

- **WHEN** 50 exports of widgets with different titles, formats and filters are made
- **THEN** the set of series names and label sets is the same as before, with larger counts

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

### Requirement: Join hint series

The endpoint SHALL expose `paneloom_join_hints_total{kind}` with the fixed values `index` and `view` (anything else is `other`), counting one for each run answer or `query_too_expensive` refusal that carried an index entry in `hints` and one for each that carried a view, as `join-hints` says. No label SHALL hold a source, table, column, widget, number or name, and the series SHALL be listed in `docs/operations.md` with the others (the existing test keeps the document equal to the rendered series).

#### Scenario: Counts

- **WHEN** a run with an index hint, a refusal with an index and a view, and a run with no hint are done
- **THEN** `{kind="index"}` rose by 2, `{kind="view"}` by 1

#### Scenario: Nothing sensitive

- **GIVEN** a hinted run over a table named `CANARY-TABLE`
- **WHEN** `/metrics` is read
- **THEN** the table name is nowhere in it

#### Scenario: Documented

- **WHEN** `docs/operations.md` is compared with the rendered series
- **THEN** the new series is in both

### Requirement: The metrics bind address

The metrics listener SHALL bind `METRICS_HOST` (an IP address; default the value of `HOST`). When the address is not loopback (`127.0.0.0/8`, `::1`), start-up SHALL log one `warn` line saying the port has no authentication and must stay inside the network, with no address in it. An invalid `METRICS_HOST` SHALL be a configuration error naming the variable. This amends "Endpoint": the listener is not tied to `HOST` only.

#### Scenario: Loopback

- **GIVEN** `METRICS_PORT=9464` and `METRICS_HOST=127.0.0.1`
- **WHEN** the service starts
- **THEN** `GET /metrics` works on `127.0.0.1:9464`, is refused on another interface address, and no warning is logged

#### Scenario: Default

- **GIVEN** `METRICS_PORT=9464`, `HOST` unset and `METRICS_HOST` unset
- **WHEN** the service starts
- **THEN** the metrics listener is on `0.0.0.0` and one warning is logged

#### Scenario: Bad value

- **WHEN** the service starts with `METRICS_HOST=localhost`
- **THEN** it stops with a configuration error naming `METRICS_HOST`
