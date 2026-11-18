# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 10.0% (1/10 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| shop-eu-revenue-filter | filters | shop | failed | 0/5 | 1 | 0/8 |
| shop-segment-category-matrix | mixed_quantities | shop | failed | 1/5 | 2 | 4/8 (+1 skipped) |

## Failures

- `shop-eu-revenue-filter`: status failed: the status is clarification, expected ok
- `shop-eu-revenue-filter`: no_error_widgets failed: the result has no widgets
- `shop-eu-revenue-filter`: has_component failed: the result has no dashboard
- `shop-eu-revenue-filter`: uses_join failed: the result has no dashboard
- `shop-eu-revenue-filter`: uses_join failed: the result has no dashboard
- `shop-eu-revenue-filter`: filter_on failed: the result has no dashboard
- `shop-eu-revenue-filter`: uses_aggregation failed: the result has no dashboard
- `shop-eu-revenue-filter`: result_scalar failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_table failed: not every widget uses the table order_items
- `shop-segment-category-matrix`: uses_join failed: no query joins orders
- `shop-segment-category-matrix`: uses_join failed: no query joins products
- `shop-segment-category-matrix`: uses_join failed: no query joins categories

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_join | 15 |
| check:filter_on | 5 |
| check:uses_table | 4 |
| check:has_component | 3 |
| check:no_error_widgets | 3 |
| check:result_scalar | 3 |
| check:status | 3 |
| check:uses_aggregation | 3 |
