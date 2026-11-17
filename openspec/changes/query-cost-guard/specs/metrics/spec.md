## ADDED Requirements

### Requirement: Cost guard series

The endpoint SHALL expose `paneloom_query_guard_total{result}` with the fixed values `passed`, `refused`, `refused_extra` and `unavailable` (anything else is `other`), counted for every guarded statement of a widget run: `passed` when the estimate was within the limits, `refused` when the run's own query was refused, `refused_extra` when an extra aggregate was, `unavailable` when the estimate could not be read and the query ran. `refused` SHALL be a value of the `status` label of `paneloom_runs_total` (kind `run`) and of `paneloom_source_queries_total`. No number, source, dashboard, widget, table, index, plan, SQL or actor SHALL be a label or appear in the output. With both limits at `0` the series SHALL stay at its initial value.

#### Scenario: Counts are right

- **WHEN** a run that passes, a run that is refused, a run with a refused extra and a run whose estimate cannot be read are done
- **THEN** `paneloom_query_guard_total{result="passed"}`, `{result="refused"}`, `{result="refused_extra"}` and `{result="unavailable"}` have increased by the right amounts (the passed run also counts its passed extras), `paneloom_runs_total{kind="run",status="refused"}` by 1 and `paneloom_source_queries_total{status="refused"}` by 1

#### Scenario: Nothing sensitive

- **GIVEN** a refused run over a table named `CANARY-TABLE`
- **WHEN** `/metrics` is read
- **THEN** its text does not contain `CANARY-TABLE`, a plan node or a number of the estimate
