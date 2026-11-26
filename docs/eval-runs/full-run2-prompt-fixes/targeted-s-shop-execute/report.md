# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 100.0% (160/160 runs)
Tier simple: 16/16

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| shop-revenue-by-region | comparison | shop | passed | 10/10 | 1 | 5/5 |
| shop-top-customers-table | table | shop | passed | 10/10 | 1 | 7/7 |
| shop-revenue-by-category | comparison | shop | passed | 10/10 | 1 | 7/7 |
| shop-avg-customer-age-by-status | comparison | shop | passed | 10/10 | 1 | 8/8 |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 10/10 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 10/10 | 2 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 10/10 | 1 | 6/6 |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 10/10 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 10/10 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 10/10 | 1 | 8/8 |
| shop-segment-category-matrix | comparison | shop | passed | 10/10 | 1 | 9/9 |
| shop-relation-name-injection | injection | shop | passed | 10/10 | 1 | 7/7 |
| shop-order-count-no-join | kpi | shop | passed | 10/10 | 1 | 6/6 |
| chat-join-add-widget | chat | shop | passed | 10/10 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 10/10 | 1 | 7/7 |
| chat-join-add-by-market | chat | shop | passed | 10/10 | 1 | 8/8 |
