# Paneloom eval report

Provider: openai-compatible (openai/gpt-oss-120b)
Mode: execute
Pass rate: 86.7% (26/30 runs, 1 errored)
Tier simple: 7/10

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 1 | 6/6 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | failed | 1/3 | 1 | 4/5 |
| crm-top-5-deals | table | crm | failed | 2/3 | 1 | 3/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 7/7 |
| crm-created-in-month | filters | crm | passed | 3/3 | 2 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | passed | 3/3 | 1 | 7/7 |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | passed | 3/3 | 1 | 10/10 |
| shop-customer-order-totals | table | shop | error | 2/3 | 1 | 0/0 |

## Failures

- `crm-funnel-by-stage`: uses_aggregation failed: no measure uses count
- `crm-top-5-deals`: has_component failed: 0 DataTable widgets, expected at least 1
- `crm-top-5-deals`: limit_at_most failed: a DataTable is missing or shows more than 5 rows
- `crm-top-5-deals`: result_row_count failed: no DataTable widget
- `shop-customer-order-totals`: error provider_http_error 429: The model server answered with an error status.

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_aggregation | 2 |
| check:has_component | 1 |
| check:limit_at_most | 1 |
| check:result_row_count | 1 |

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 | 1 |
