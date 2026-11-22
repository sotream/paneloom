# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: static
Pass rate: 100.0% (145/145 runs)
Tier simple: 29/29

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-largest-deal | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-readings-per-cluster | comparison | infra | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-recent-leads | table | crm | passed | 5/5 | 1 | 7/7 |
| infra-top-3-cpu-hosts | table | infra | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 6/6 |
| infra-avg-cpu-by-host | mixed_quantities | infra | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 3/3 |
| infra-average-value-per-host | ambiguous | infra | passed | 5/5 | 1 | 3/3 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-direction-source-table | table | crm | passed | 5/5 | 1 | 6/6 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 2 | 7/7 (+1 skipped) |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-segment-category-matrix | mixed_quantities | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| chat-join-add-by-market | chat | shop | passed | 5/5 | 1 | 8/8 |
