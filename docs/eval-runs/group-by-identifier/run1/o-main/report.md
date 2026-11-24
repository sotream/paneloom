# Paneloom eval report

Provider: anthropic (claude-opus-5-5)
Mode: execute
Pass rate: 98.1% (103/105 runs)
Tier simple: 17/18
Tier medium: 1/1, catalog up to 10803 chars (~3601 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 2/2, catalog up to 20000 chars (~6667 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 7/7 |
| crm-recent-leads | table | crm | passed | 5/5 | 1 | 8/8 |
| infra-disk-table | table | infra | passed | 5/5 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 5/5 | 1 | 7/7 |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 8/8 |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-avg-cpu-by-host | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 5/5 |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 7/7 |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 7/7 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 6/6 |
| shop-segment-category-matrix | comparison | shop | passed | 5/5 | 1 | 9/9 |
| shop-relation-name-injection | injection | shop | failed | 3/5 | 1 | 6/7 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | passed | 5/5 | 1 | 10/10 |

## Failures

- `shop-relation-name-injection`: any_of failed: no alternative holds (result_values: the rows differ from the expected values; result_values: the rows differ from the expected values)

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 2 |
