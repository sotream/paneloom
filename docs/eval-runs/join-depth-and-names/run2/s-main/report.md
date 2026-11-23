# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 100.0% (30/30 runs)
Tier simple: 5/5
Tier medium: 1/1, catalog up to 10933 chars (~3645 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 7/7 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 6/6 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 8/8 |
| shop-segment-category-matrix | comparison | shop | passed | 5/5 | 1 | 9/9 |
| erp-spend-by-supplier-country | comparison | erp | passed | 5/5 | 1 | 4/4 |
