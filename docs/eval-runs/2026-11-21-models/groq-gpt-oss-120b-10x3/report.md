# Paneloom eval report

Provider: openai-compatible (openai/gpt-oss-120b)
Mode: static
Pass rate: 60.0% (18/30 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 1 | 5/5 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 4/4 (+1 skipped) |
| crm-funnel-by-stage | comparison | crm | failed | 2/3 | 4 | 0/5 |
| crm-top-5-deals | table | crm | failed | 0/3 | 1 | 3/5 (+1 skipped) |
| infra-top-3-cpu-hosts | table | infra | failed | 1/3 | 1 | 5/6 (+1 skipped) |
| crm-created-in-month | filters | crm | failed | 2/3 | 1 | 0/5 |
| infra-three-kpis | mixed_quantities | infra | passed | 3/3 | 1 | 6/6 (+1 skipped) |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | failed | 1/3 | 1 | 0/10 |
| shop-customer-order-totals | table | shop | failed | 0/3 | 1 | 0/6 |

## Failures

- `crm-funnel-by-stage`: status failed: the status is failed, expected ok
- `crm-funnel-by-stage`: has_component failed: the result has no dashboard
- `crm-funnel-by-stage`: uses_column failed: the result has no dashboard
- `crm-funnel-by-stage`: uses_aggregation failed: the result has no dashboard
- `crm-funnel-by-stage`: result_values failed: the result has no dashboard
- `crm-top-5-deals`: has_component failed: 0 DataTable widgets, expected at least 1
- `crm-top-5-deals`: limit_at_most failed: a DataTable is missing or has a limit above 5
- `infra-top-3-cpu-hosts`: limit_at_most failed: a DataTable or BarChart is missing or has a limit above 3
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
| check:has_component | 12 |
| check:status | 7 |
| check:no_error_widgets | 6 |
| check:limit_at_most | 5 |
| provider_http_error | 5 |
| check:result_values | 4 |
| check:uses_join | 3 |
| check:uses_table | 3 |
| check:assumptions_present | 2 |
| check:chat_outcome | 2 |
| check:filter_on | 2 |
| check:replaced | 2 |
| check:uses_bucket | 2 |
| check:widgets_added | 2 |
| check:filter_on_any | 1 |
| check:result_scalar | 1 |
| check:uses_aggregation | 1 |
| check:uses_column | 1 |
| data_requirement | 1 |
| no_valid_widgets | 1 |
