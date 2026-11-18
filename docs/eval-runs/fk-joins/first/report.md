# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 86.7% (65/75 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | failed | 4/5 | 2 | 0/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | failed | 0/5 | 1 | 6/7 (+1 skipped) |
| shop-segment-category-matrix | mixed_quantities | shop | failed | 2/5 | 1 | 0/9 |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| chat-join-add-widget | chat | shop | failed | 4/5 | 1 | 1/7 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |

## Failures

- `shop-headcount-per-manager`: status failed: the status is failed, expected ok
- `shop-headcount-per-manager`: no_error_widgets failed: the result has no widgets
- `shop-headcount-per-manager`: has_component failed: the result has no dashboard
- `shop-headcount-per-manager`: uses_table failed: the result has no dashboard
- `shop-headcount-per-manager`: uses_join failed: the result has no dashboard
- `shop-headcount-per-manager`: uses_column failed: the result has no dashboard
- `shop-headcount-per-manager`: uses_aggregation failed: the result has no dashboard
- `shop-headcount-per-manager`: result_values failed: the result has no dashboard
- `shop-eu-revenue-filter`: filter_on failed: no filter on name as required
- `shop-segment-category-matrix`: status failed: the status is clarification, expected ok
- `shop-segment-category-matrix`: no_error_widgets failed: the result has no widgets
- `shop-segment-category-matrix`: has_component failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_table failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: uses_join failed: the result has no dashboard
- `shop-segment-category-matrix`: result_values failed: the result has no dashboard
- `chat-join-add-widget`: status failed: the status is clarification, expected ok
- `chat-join-add-widget`: chat_outcome failed: the outcome is clarify, expected changes
- `chat-join-add-widget`: widgets_added failed: 0 widgets added
- `chat-join-add-widget`: no_error_widgets failed: the result has no widgets
- `chat-join-add-widget`: uses_join failed: the result has no dashboard
- `chat-join-add-widget`: uses_join failed: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_join | 17 |
| check:no_error_widgets | 6 |
| check:status | 6 |
| check:filter_on | 5 |
| check:has_component | 5 |
| check:uses_aggregation | 4 |
| check:uses_table | 4 |
| check:result_scalar | 3 |
| check:result_values | 2 |
| check:chat_outcome | 1 |
| check:uses_column | 1 |
| check:widgets_added | 1 |
| join_fan_out | 1 |
| no_valid_widgets | 1 |
