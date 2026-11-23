# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 99.0% (515/520 runs)
Tier simple: 90/93
Tier medium: 5/5, catalog up to 10809 chars (~3603 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 6/6, catalog up to 20000 chars (~6667 tokens of 8192, the smallest local context the selection prompt must fit)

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
| crm-leads-per-week | trend | crm | failed | 4/5 | 1 | 0/5 |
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
| crm-period-stated-year | filters | crm | passed | 5/5 | 2 | 6/6 |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-stage-stays | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-direction-peak-cpu | kpi | infra | passed | 5/5 | 1 | 8/8 |
| infra-direction-host-count | kpi | infra | failed | 4/5 | 1 | 5/7 |
| hd-direction-open-tickets | kpi | helpdesk | passed | 5/5 | 1 | 7/7 |
| hd-direction-resolution-time | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected-pinned | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-answers-a-question | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 2 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 5/5 |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 7/7 |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 7/7 |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 2 | 8/8 |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-customer-order-totals | table | shop | failed | 2/5 | 1 | 5/6 |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 8/8 |
| shop-segment-category-matrix | comparison | shop | passed | 5/5 | 1 | 9/9 |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 7/7 |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 6/6 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |
| chat-join-add-by-market | chat | shop | passed | 5/5 | 1 | 8/8 |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 1 | 8/8 |
| erp-spend-by-supplier-country | comparison | erp | passed | 5/5 | 1 | 4/4 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| erp-chat-add-work-orders | chat | erp | passed | 5/5 | 1 | 10/10 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 6/6 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | passed | 5/5 | 1 | 10/10 |
| ent-chat-add-tickets-by-priority | chat | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |

## Skipped (offline only)

- `erp-fallback-filter`
- `ent-fallback-timeout`

## Failures

- `crm-leads-per-week`: status failed: the status is failed, expected ok
- `crm-leads-per-week`: no_error_widgets failed: the result has no widgets
- `crm-leads-per-week`: has_component failed: the result has no dashboard
- `crm-leads-per-week`: uses_bucket failed: the result has no dashboard
- `crm-leads-per-week`: result_values failed: the result has no dashboard
- `infra-direction-host-count`: polarity_set failed: a KpiCard or delta column has no polarity
- `infra-direction-host-count`: polarity_neutral_when_unclear failed: the direction is not clear, so the polarity must be neutral
- `shop-customer-order-totals`: any_of failed: no alternative holds (result_values: 60 rows, expected 61; result_values: the rows differ from the expected values)

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 3 |
| check:has_component | 1 |
| check:no_error_widgets | 1 |
| check:polarity_neutral_when_unclear | 1 |
| check:polarity_set | 1 |
| check:result_values | 1 |
| check:status | 1 |
| check:uses_bucket | 1 |
| provider_timeout | 1 |
