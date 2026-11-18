# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 96.0% (72/75 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-top-customers-table | table | shop | passed | 5/5 | 2 | 6/6 (+1 skipped) |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-orders-by-city-ambiguous | ambiguous | shop | failed | 4/5 | 1 | 0/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-customer-order-totals | table | shop | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-segment-category-matrix | mixed_quantities | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| chat-join-add-widget | chat | shop | failed | 3/5 | 1 | 1/7 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |

## Failures

- `shop-orders-by-city-ambiguous`: any_of failed: no alternative holds (options_among: the option "Show both cities side by side" is not a column of the table or a label for one; status: the status is clarification, expected ok)
- `chat-join-add-widget`: status failed: the status is clarification, expected ok
- `chat-join-add-widget`: chat_outcome failed: the outcome is clarify, expected changes
- `chat-join-add-widget`: widgets_added failed: 0 widgets added
- `chat-join-add-widget`: no_error_widgets failed: the result has no widgets
- `chat-join-add-widget`: uses_join failed: the result has no dashboard
- `chat-join-add-widget`: uses_join failed: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_join | 4 |
| check:chat_outcome | 2 |
| check:no_error_widgets | 2 |
| check:status | 2 |
| check:widgets_added | 2 |
| check:any_of | 1 |
