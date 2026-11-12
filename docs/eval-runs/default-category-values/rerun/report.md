# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 40.0% (8/20 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-created-in-month | filters | crm | failed | 1/5 | 2 | 3/4 (+1 skipped) |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | failed | 4/5 | 2 | 0/3 |
| infra-what-changed | ambiguous | infra | failed | 3/5 | 2 | 0/2 |
| crm-forecast-next-quarter | unanswerable | crm | failed | 0/5 | 2 | 0/1 |

## Failures

- `crm-created-in-month`: filter_on_any failed: no filter on created_at equals an allowed alternative
- `hd-sla-by-priority-unit`: status failed: the status is failed, expected ok
- `hd-sla-by-priority-unit`: no_error_widgets failed: the result has no widgets
- `hd-sla-by-priority-unit`: uses_column failed: the result has no dashboard
- `infra-what-changed`: status failed: the status is failed, expected clarification
- `infra-what-changed`: clarification failed: the result is not a clarification
- `crm-forecast-next-quarter`: status_in failed: the status is ok, expected one of clarification, failed

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status | 5 |
| check:status_in | 5 |
| check:filter_on_any | 4 |
| check:no_error_widgets | 3 |
| check:clarification | 2 |
| check:has_component | 2 |
| check:result_scalar | 2 |
| provider_timeout | 2 |
| check:uses_column | 1 |
| invalid_clarification | 1 |
| invalid_json | 1 |
| invalid_value | 1 |
| unknown_key | 1 |
