# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 72.0% (18/25 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| infra-top-3-cpu-hosts | table | infra | failed | 0/5 | 2 | 4/6 (+1 skipped) |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 2 | 5/5 |
| crm-filter-by-source | filters | crm | failed | 4/5 | 2 | 0/4 |
| infra-what-changed | ambiguous | infra | failed | 4/5 | 2 | 0/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | passed | 5/5 | 1 | 2/2 |

## Failures

- `infra-top-3-cpu-hosts`: has_component failed: 0 DataTable widgets, expected at least 1
- `infra-top-3-cpu-hosts`: limit_at_most failed: a DataTable is missing or has a limit above 3
- `crm-filter-by-source`: status failed: the status is partial, expected ok
- `crm-filter-by-source`: no_error_widgets failed: a widget is in the error state
- `crm-filter-by-source`: has_filter_widget_on failed: no Filter widget on source
- `crm-filter-by-source`: widget_count failed: 1 widgets
- `infra-what-changed`: status failed: the status is failed, expected clarification
- `infra-what-changed`: clarification failed: the result is not a clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:has_component | 5 |
| check:limit_at_most | 5 |
| check:status | 2 |
| check:clarification | 1 |
| check:has_filter_widget_on | 1 |
| check:no_error_widgets | 1 |
| check:widget_count | 1 |
| invalid_clarification | 1 |
| invalid_value | 1 |
