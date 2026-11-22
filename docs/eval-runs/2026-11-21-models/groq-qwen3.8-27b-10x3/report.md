# Paneloom eval report

Provider: openai-compatible (qwen/qwen3.8-27b)
Mode: static
Pass rate: 73.3% (22/30 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 2 | 5/5 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 4/4 (+1 skipped) |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 4/4 (+1 skipped) |
| crm-top-5-deals | table | crm | failed | 1/3 | 1 | 0/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 6/6 (+1 skipped) |
| crm-created-in-month | filters | crm | failed | 2/3 | 2 | 0/5 |
| infra-three-kpis | mixed_quantities | infra | failed | 1/3 | 1 | 0/7 |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | failed | 1/3 | 1 | 0/10 |
| shop-customer-order-totals | table | shop | failed | 2/3 | 1 | 0/6 |

## Failures

- `crm-top-5-deals`: status failed: the status is failed, expected ok
- `crm-top-5-deals`: no_error_widgets failed: the result has no widgets
- `crm-top-5-deals`: has_component failed: the result has no dashboard
- `crm-top-5-deals`: ordered_by failed: the result has no dashboard
- `crm-top-5-deals`: limit_at_most failed: the result has no dashboard
- `crm-top-5-deals`: result_row_count failed: the result has no dashboard
- `crm-created-in-month`: status failed: the status is failed, expected ok
- `crm-created-in-month`: no_error_widgets failed: the result has no widgets
- `crm-created-in-month`: has_component failed: the result has no dashboard
- `crm-created-in-month`: filter_on_any failed: the result has no dashboard
- `crm-created-in-month`: result_scalar failed: the result has no dashboard
- `infra-three-kpis`: status failed: the status is failed, expected ok
- `infra-three-kpis`: no_error_widgets failed: the result has no widgets
- `infra-three-kpis`: widget_count failed: the result has no dashboard
- `infra-three-kpis`: filter_on failed: the result has no dashboard
- `infra-three-kpis`: filter_on failed: the result has no dashboard
- `infra-three-kpis`: filter_on failed: the result has no dashboard
- `infra-three-kpis`: result_scalar failed: the result has no dashboard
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
| check:filter_on | 8 |
| check:has_component | 8 |
| check:no_error_widgets | 8 |
| check:status | 8 |
| provider_http_error | 8 |
| check:result_scalar | 3 |
| check:assumptions_present | 2 |
| check:chat_outcome | 2 |
| check:limit_at_most | 2 |
| check:ordered_by | 2 |
| check:replaced | 2 |
| check:result_row_count | 2 |
| check:uses_bucket | 2 |
| check:widget_count | 2 |
| check:widgets_added | 2 |
| check:filter_on_any | 1 |
| check:result_values | 1 |
| check:uses_join | 1 |
| check:uses_table | 1 |
