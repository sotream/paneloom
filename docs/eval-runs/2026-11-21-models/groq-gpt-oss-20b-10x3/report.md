# Paneloom eval report

Provider: openai-compatible (openai/gpt-oss-20b)
Mode: static
Pass rate: 80.0% (24/30 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 2 | 5/5 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 4/4 (+1 skipped) |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 4/4 (+1 skipped) |
| crm-top-5-deals | table | crm | passed | 3/3 | 1 | 5/5 (+1 skipped) |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 6/6 (+1 skipped) |
| crm-created-in-month | filters | crm | failed | 0/3 | 1 | 0/5 |
| infra-three-kpis | mixed_quantities | infra | passed | 3/3 | 1 | 6/6 (+1 skipped) |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | failed | 2/3 | 1 | 0/10 |
| shop-customer-order-totals | table | shop | failed | 1/3 | 1 | 0/6 |

## Failures

- `crm-created-in-month`: status failed: the status is clarification, expected ok
- `crm-created-in-month`: no_error_widgets failed: the result has no widgets
- `crm-created-in-month`: has_component failed: the result has no dashboard
- `crm-created-in-month`: filter_on_any failed: the result has no dashboard
- `crm-created-in-month`: result_scalar failed: the result has no dashboard
- `chat-add-first-message`: status failed: the status is failed, expected ok
- `chat-add-first-message`: chat_outcome failed: the result is not a chat turn
- `chat-add-first-message`: widgets_added failed: the result is not a chat turn
- `chat-add-first-message`: replaced failed: the result is not a chat turn
- `chat-add-first-message`: no_error_widgets failed: the result has no widgets
- `chat-add-first-message`: has_component failed: the result has no dashboard
- `chat-add-first-message`: has_component failed: the result has no dashboard
- `chat-add-first-message`: filter_on failed: the result has no dashboard
- `chat-add-first-message`: uses_bucket failed: the result has no dashboard
- `chat-add-first-message`: assumptions_present failed: the result has no dashboard
- `shop-customer-order-totals`: status failed: the status is failed, expected ok
- `shop-customer-order-totals`: no_error_widgets failed: the result has no widgets
- `shop-customer-order-totals`: has_component failed: the result has no dashboard
- `shop-customer-order-totals`: uses_table failed: the result has no dashboard
- `shop-customer-order-totals`: uses_join failed: the result has no dashboard
- `shop-customer-order-totals`: result_values failed: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:has_component | 7 |
| check:no_error_widgets | 6 |
| check:status | 6 |
| check:filter_on_any | 3 |
| check:result_scalar | 3 |
| provider_http_error | 3 |
| check:result_values | 2 |
| check:uses_join | 2 |
| check:uses_table | 2 |
| check:assumptions_present | 1 |
| check:chat_outcome | 1 |
| check:filter_on | 1 |
| check:replaced | 1 |
| check:uses_bucket | 1 |
| check:widgets_added | 1 |
