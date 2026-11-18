# metrics Specification

## Purpose
TBD - created by archiving change add-limits-and-metrics. Update Purpose after archive.

## Requirements

### Requirement: Endpoint

`METRICS_PORT` (1 to 65535, must differ from `PORT`; unset means off) SHALL start a second HTTP listener that serves only `GET /metrics` in the Prometheus text exposition format (`text/plain; version=0.0.4`); every other path or method on it SHALL be `404` or `405`. The main port SHALL NOT serve `/metrics`. The metrics listener SHALL need no credential and SHALL stop with the service on shutdown. The documentation SHALL say the port must be reachable only inside the network, and the Kubernetes manifests and Compose SHALL NOT publish it outside the cluster or host.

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
