# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: static
Pass rate: 66.7% (20/30 runs)
Tier simple: 2/3

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-filter-by-lead-name | filters | crm | failed | 0/10 | 1 | 0/5 |
| crm-lead-name-filter-only | filters | crm | passed | 10/10 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 10/10 | 1 | 5/5 |

## Failures

- `crm-filter-by-lead-name`: status failed: the status is clarification, expected ok
- `crm-filter-by-lead-name`: no_error_widgets failed: the result has no widgets
- `crm-filter-by-lead-name`: has_component failed: the result has no dashboard
- `crm-filter-by-lead-name`: no_filter_widget_on failed: the result has no dashboard
- `crm-filter-by-lead-name`: assumptions_include failed: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:assumptions_include | 10 |
| check:has_component | 10 |
| check:no_error_widgets | 10 |
| check:no_filter_widget_on | 10 |
| check:status | 10 |
