# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 98.8% (79/80 runs)
Tier simple: 10/11
Tier medium: 2/2, catalog up to 10936 chars (~3646 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 3/3, catalog up to 19980 chars (~6660 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 5/5 |
| shop-top-customers-table | table | shop | failed | 4/5 | 1 | 6/7 |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 7/7 |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 6/6 |
| shop-segment-category-matrix | comparison | shop | passed | 5/5 | 1 | 9/9 |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 7/7 |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 6/6 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |

## Failures

- `shop-top-customers-table`: any_of failed: [1] result_values: the rows differ from the expected values; [2] result_values: the rows differ from the expected values; [3] result_values: the rows differ from the expected values; [4] result_values: the rows differ from the expected values; [5] assumptions_include: no assumption matches pending; [6] assumptions_include: no assumption matches pending

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |
