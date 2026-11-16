# monitoring-alerts Specification

## Purpose
TBD - created by archiving change production-readiness-ops. Update Purpose after archive.

## Requirements

### Requirement: The metrics are listed from the code

`docs/operations.md` SHALL list the series that `GET /metrics` serves on `METRICS_PORT` (a port other than `PORT`, unset means off, no authentication, not published by the manifests), with their labels, and a test SHALL fail when the list and `packages/backend/src/metrics.ts` differ. The series are:

| Series | Type | Labels |
| --- | --- | --- |
| `paneloom_http_requests_total` | counter | `method`, `route`, `status_class` (`1xx` to `5xx`) |
| `paneloom_http_request_duration_seconds` | histogram | `method`, `route` |
| `paneloom_runs_total` | counter | `kind` (`generate`, `edit`, `run`), `status` (`ok`, `partial`, `clarification`, `failed`, `rejected`, `timeout`, `unreachable`) |
| `paneloom_run_duration_seconds` | histogram | `kind` |
| `paneloom_model_tokens_total` | counter | `direction` (`input`, `output`) |
| `paneloom_source_queries_total` | counter | `status` (`ok`, `rejected`, `timeout`, `unreachable`) |
| `paneloom_rate_limited_total` | counter | `limit` (`requests`, `model`, `auth_failures`) |
| `paneloom_budget_rejected_total` | counter | `budget` (`source_queries`, `model_tokens`) |
| `paneloom_store_pool` | gauge | `state` (`total`, `idle`, `waiting`) |
| `paneloom_build_info` | gauge | `version` |
| `paneloom_event_loop_lag_seconds` | gauge | none |
| `paneloom_resident_memory_bytes` | gauge | none |

The histograms use the buckets 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10 and 30 seconds. A value outside a fixed label set is reported as `other`. No id, text, SQL or address is a label.

#### Scenario: A series is added

- **WHEN** a series is added to `metrics.ts` and not to the table
- **THEN** the docs test fails and names it

### Requirement: Alert rules

The repository SHALL ship `deploy/monitoring/paneloom.rules.yaml`, a Prometheus rules file whose expressions use only the series above and `up`, and which `promtool check rules` accepts in CI (digest-pinned image). A test SHALL fail when a rule names a `paneloom_` series the code does not render. The file SHALL say that thresholds are starting values to tune. The rules are:

| Alert | Expression (summed over replicas) | For | Severity |
| --- | --- | --- | --- |
| `PaneloomDown` | `up{job="paneloom"} == 0` | 2m | page |
| `PaneloomServerErrors` | share of `status_class="5xx"` in `paneloom_http_requests_total` over 5m above 0.05 | 10m | page |
| `PaneloomSlowRequests` | p95 of `paneloom_http_request_duration_seconds` over 5m above 2.5 s, excluding the generation routes | 10m | ticket |
| `PaneloomRunsFailing` | share of `status=~"failed\|timeout\|unreachable"` in `paneloom_runs_total` over 15m above 0.2, per `kind` | 15m | ticket |
| `PaneloomSourceUnreachable` | `increase(paneloom_source_queries_total{status=~"unreachable\|timeout"}[10m]) > 5` | 0m | ticket |
| `PaneloomStorePoolWaiting` | `paneloom_store_pool{state="waiting"} > 0` | 5m | page |
| `PaneloomSignInFailures` | `sum(rate(paneloom_rate_limited_total{limit="auth_failures"}[5m])) > 0.2` | 10m | ticket |
| `PaneloomRateLimited` | `sum(rate(paneloom_rate_limited_total{limit=~"requests\|model"}[5m])) > 1` | 10m | ticket |
| `PaneloomBudgetSpent` | `increase(paneloom_budget_rejected_total[1h]) > 0` | 0m | ticket |
| `PaneloomEventLoopLag` | `max(paneloom_event_loop_lag_seconds) > 0.1` | 10m | ticket |
| `PaneloomVersionSkew` | `count(count by (version) (paneloom_build_info)) > 1` | 30m | ticket |

The job label `paneloom` is an assumption of the example; the operator sets their own. There is no rule for readiness or backup age because the service exports no such series: readiness belongs to the orchestrator probes and backup age to the backup job.

#### Scenario: Rules file is valid

- **WHEN** CI runs `promtool check rules deploy/monitoring/paneloom.rules.yaml`
- **THEN** it exits 0

#### Scenario: Rule names a missing series

- **WHEN** a rule uses `paneloom_cache_hits_total`
- **THEN** the test fails because `metrics.ts` does not render it

### Requirement: A runbook without Grafana

`docs/operations.md` SHALL give, for each alert, what it means, the first command and the first fix, using only `curl`, `paneloom healthcheck`, `psql`, `jq` on the JSON logs, the orchestrator's log command and `GET /api/v1/runs`. For example, `PaneloomStorePoolWaiting`: `curl -s :$METRICS_PORT/metrics | grep paneloom_store_pool`, then `psql` `SELECT count(*), state FROM pg_stat_activity GROUP BY state`, then raise the database connection limit or lower the replica count. The runbook SHALL say that a log line and an audit entry carry the `traceId` of the request and that no credential, query text or value is in either.

#### Scenario: Pool alert

- **WHEN** `PaneloomStorePoolWaiting` fires
- **THEN** the runbook entry names the series to read, the SQL to run on the store and the two ways to relieve it

#### Scenario: Every alert has an entry

- **WHEN** an alert is in the rules file
- **THEN** the runbook has an entry of the same name, and a docs test fails otherwise
