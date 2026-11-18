## ADDED Requirements

### Requirement: Exports in the series

An audit entry of kind `export` SHALL be counted in `paneloom_runs_total{kind="export",status}` and `paneloom_run_duration_seconds{kind="export"}` (`export` is a value of the fixed `kind` set), and an export SHALL also increment `paneloom_source_queries_total{status}` like a run, because it queries the source. `export` SHALL be a value of the fixed set of the `limit` label of `paneloom_rate_limited_total`. No new series name SHALL be added and no label SHALL carry a title, a file name or a format.

#### Scenario: Counted

- **WHEN** an export succeeds and another is refused by `RATE_LIMIT_EXPORT`
- **THEN** `/metrics` shows `paneloom_runs_total{kind="export",status="ok"} 1`, a source query with `status="ok"`, and `paneloom_rate_limited_total{limit="export"} 1`

#### Scenario: Bounded series

- **WHEN** 50 exports of widgets with different titles, formats and filters are made
- **THEN** the set of series names and label sets is the same as before, with larger counts
