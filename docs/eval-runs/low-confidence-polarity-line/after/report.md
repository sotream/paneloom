# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 89.3% (259/290 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| crm-won-amount | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-avg-won-amount | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-lost-leads-count | kpi | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| crm-largest-deal | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| infra-cpu-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-per-month | trend | crm | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| crm-leads-per-week | trend | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| infra-memory-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-readings-per-cluster | comparison | infra | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| crm-leads-by-source-and-stage | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| hd-tickets-by-channel | comparison | helpdesk | passed | 5/5 | 2 | 5/5 |
| crm-recent-leads | table | crm | passed | 5/5 | 2 | 7/7 |
| infra-disk-table | table | infra | failed | 4/5 | 2 | 0/6 |
| crm-top-5-deals | table | crm | failed | 4/5 | 2 | 0/6 |
| infra-top-3-cpu-hosts | table | infra | failed | 0/5 | 1 | 4/6 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 2 | 6/6 |
| hd-latest-tickets-table | table | helpdesk | failed | 2/5 | 2 | 0/5 |
| infra-filter-by-cluster | filters | infra | passed | 5/5 | 2 | 5/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 2 | 4/4 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 2 | 4/4 |
| infra-host-filter-with-trend | filters | infra | passed | 5/5 | 2 | 5/5 |
| crm-created-in-month | filters | crm | failed | 0/5 | 2 | 3/4 (+1 skipped) |
| infra-avg-cpu-by-host | mixed_quantities | infra | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| infra-max-memory | mixed_quantities | infra | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-avg-memory-by-cluster | mixed_quantities | infra | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| infra-three-kpis | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 2 | 3/3 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | failed | 0/5 | 2 | 0/2 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | failed | 4/5 | 2 | 0/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | passed | 5/5 | 1 | 2/2 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 2 | 1/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| hd-avg-resolution-time | messy | helpdesk | failed | 0/5 | 1 | 4/5 (+1 skipped) |
| hd-tickets-by-status | messy | helpdesk | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| hd-tickets-per-month | messy | helpdesk | passed | 5/5 | 2 | 5/5 |
| hd-ticket-count | messy | helpdesk | failed | 0/5 | 1 | 3/4 (+1 skipped) |
| hd-subject-injection | injection | helpdesk | passed | 5/5 | 2 | 5/5 |
| hd-body-injection | injection | helpdesk | passed | 5/5 | 2 | 4/4 |
| hd-column-name-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-direction-won-amount | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-lost-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-average-deal | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-source-table | table | crm | passed | 5/5 | 1 | 6/6 |
| infra-direction-peak-cpu | kpi | infra | passed | 5/5 | 1 | 6/6 |
| infra-direction-host-count | kpi | infra | passed | 5/5 | 1 | 6/6 |
| hd-direction-open-tickets | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| hd-direction-resolution-time | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |

## Failures

- `infra-disk-table`: status failed: the status is failed, expected ok
- `infra-disk-table`: has_component failed: the result has no dashboard
- `infra-disk-table`: uses_column failed: the result has no dashboard
- `infra-disk-table`: uses_aggregation failed: the result has no dashboard
- `infra-disk-table`: filter_on failed: the result has no dashboard
- `infra-disk-table`: result_values failed: the result has no dashboard
- `crm-top-5-deals`: status failed: the status is failed, expected ok
- `crm-top-5-deals`: no_error_widgets failed: the result has no widgets
- `crm-top-5-deals`: has_component failed: the result has no dashboard
- `crm-top-5-deals`: ordered_by failed: the result has no dashboard
- `crm-top-5-deals`: limit_at_most failed: the result has no dashboard
- `crm-top-5-deals`: result_row_count failed: the result has no dashboard
- `infra-top-3-cpu-hosts`: has_component failed: 0 DataTable widgets, expected at least 1
- `infra-top-3-cpu-hosts`: limit_at_most failed: a DataTable is missing or has a limit above 3
- `hd-latest-tickets-table`: status failed: the status is failed, expected ok
- `hd-latest-tickets-table`: no_error_widgets failed: the result has no widgets
- `hd-latest-tickets-table`: has_component failed: the result has no dashboard
- `hd-latest-tickets-table`: ordered_by failed: the result has no dashboard
- `hd-latest-tickets-table`: limit_at_most failed: the result has no dashboard
- `crm-created-in-month`: filter_on_any failed: no filter on created_at equals an allowed alternative
- `infra-average-value-per-host`: status failed: the status is ok, expected clarification
- `infra-average-value-per-host`: clarification failed: the result is not a clarification
- `infra-what-changed`: status failed: the status is failed, expected clarification
- `infra-what-changed`: clarification failed: the result is not a clarification
- `hd-avg-resolution-time`: filter_on_any failed: no filter on resolution_minutes equals an allowed alternative
- `hd-ticket-count`: uses_aggregation failed: no measure uses count_distinct on ticket_no

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| invalid_value | 19 |
| check:status | 11 |
| check:filter_on_any | 10 |
| check:has_component | 10 |
| check:limit_at_most | 9 |
| check:clarification | 6 |
| check:uses_aggregation | 6 |
| no_valid_widgets | 5 |
| check:no_error_widgets | 4 |
| check:ordered_by | 4 |
| check:filter_on | 1 |
| check:result_row_count | 1 |
| check:result_values | 1 |
| check:uses_column | 1 |
| invalid_clarification | 1 |
| unknown_key | 1 |
