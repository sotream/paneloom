# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 99.6% (463/465 runs)
Tier simple: 91/93

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-won-amount | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-avg-won-amount | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-lost-leads-count | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-largest-deal | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-leads-per-month | trend | crm | passed | 5/5 | 1 | 5/5 |
| infra-cpu-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-per-month | trend | crm | passed | 5/5 | 1 | 5/5 |
| crm-leads-per-week | trend | crm | passed | 5/5 | 1 | 5/5 |
| infra-memory-over-time | trend | infra | passed | 5/5 | 1 | 6/6 |
| crm-funnel-by-stage | comparison | crm | passed | 5/5 | 1 | 5/5 |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 5/5 |
| infra-readings-per-cluster | comparison | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 7/7 |
| crm-leads-by-source-and-stage | comparison | crm | passed | 5/5 | 1 | 5/5 |
| hd-tickets-by-channel | comparison | helpdesk | passed | 5/5 | 1 | 8/8 |
| crm-recent-leads | table | crm | passed | 5/5 | 1 | 8/8 |
| infra-disk-table | table | infra | passed | 5/5 | 1 | 6/6 |
| crm-top-5-deals | table | crm | passed | 5/5 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 5/5 | 1 | 7/7 |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 8/8 |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-filter-by-cluster | filters | infra | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 1 | 6/6 |
| infra-host-filter-with-trend | filters | infra | passed | 5/5 | 1 | 5/5 |
| crm-created-in-month | filters | crm | passed | 5/5 | 1 | 6/6 |
| infra-avg-cpu-by-host | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 |
| infra-max-memory | mixed_quantities | infra | passed | 5/5 | 1 | 5/5 |
| infra-avg-memory-by-cluster | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | passed | 5/5 | 1 | 7/7 |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | passed | 5/5 | 1 | 3/3 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | passed | 5/5 | 1 | 2/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | passed | 5/5 | 1 | 1/1 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| hd-avg-resolution-time | messy | helpdesk | passed | 5/5 | 1 | 7/7 |
| hd-tickets-by-status | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-tickets-per-month | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 6/6 |
| hd-subject-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-body-injection | injection | helpdesk | passed | 5/5 | 1 | 4/4 |
| hd-column-name-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-direction-won-amount | kpi | crm | passed | 5/5 | 1 | 7/7 |
| crm-direction-lost-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-average-deal | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-source-table | table | crm | passed | 5/5 | 1 | 6/6 |
| crm-period-ambiguous-month | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-period-stated-year | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-stage-stays | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 2 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-direction-peak-cpu | kpi | infra | passed | 5/5 | 1 | 8/8 |
| infra-direction-host-count | kpi | infra | passed | 5/5 | 1 | 7/7 |
| hd-direction-open-tickets | kpi | helpdesk | passed | 5/5 | 1 | 7/7 |
| hd-direction-resolution-time | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected-pinned | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-answers-a-question | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 5/5 |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 7/7 |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 7/7 |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 6/6 |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | failed | 4/5 | 2 | 0/8 |
| shop-segment-category-matrix | comparison | shop | failed | 4/5 | 2 | 0/9 |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 7/7 |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 6/6 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |
| chat-join-add-by-market | chat | shop | passed | 5/5 | 1 | 8/8 |

## Failures

- `shop-eu-revenue-filter`: status failed: the status is failed, expected ok
- `shop-eu-revenue-filter`: no_error_widgets failed: the result has no widgets
- `shop-eu-revenue-filter`: has_component failed: the result has no dashboard
- `shop-eu-revenue-filter`: uses_join failed: the result has no dashboard
- `shop-eu-revenue-filter`: uses_join failed: the result has no dashboard
- `shop-eu-revenue-filter`: filter_on failed: the result has no dashboard
- `shop-eu-revenue-filter`: uses_aggregation failed: the result has no dashboard
- `shop-eu-revenue-filter`: any_of failed: [1] result_scalar: the result has no dashboard; [2] result_scalar: the result has no dashboard; [3] assumptions_include: the result has no dashboard; [4] assumptions_include: the result has no dashboard; [5] assumptions_include: the result has no dashboard; [6] assumptions_include: the result has no dashboard
- `shop-segment-category-matrix`: status failed: the status is failed, expected ok
- `shop-segment-category-matrix`: no_error_widgets failed: the result has no widgets
- `shop-segment-category-matrix`: has_component failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_table failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: any_of failed: [1] result_values: the result has no dashboard; [2] result_values: the result has no dashboard; [3] assumptions_include: the result has no dashboard; [4] assumptions_include: the result has no dashboard; [5] assumptions_include: the result has no dashboard; [6] assumptions_include: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_join | 6 |
| check:any_of | 2 |
| check:has_component | 2 |
| check:no_error_widgets | 2 |
| check:status | 2 |
| invalid_type | 2 |
| no_valid_widgets | 2 |
| check:filter_on | 1 |
| check:uses_aggregation | 1 |
| check:uses_table | 1 |
