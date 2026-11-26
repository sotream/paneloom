# Paneloom eval report

Provider: openai-compatible (unknown)
Mode: execute
Pass rate: 83.3% (25/30 runs, 2 errored)
Tier simple: 7/10

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | failed | 1/3 | 1 | 5/6 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 5/5 |
| crm-top-5-deals | table | crm | passed | 3/3 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 7/7 |
| crm-created-in-month | filters | crm | passed | 3/3 | 2 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | passed | 3/3 | 1 | 7/7 |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | failed | 2/3 | 2 | 9/10 |
| shop-customer-order-totals | table | shop | failed | 1/3 | 2 | 5/6 |

## Failures

- `crm-total-leads`: uses_aggregation failed: no measure uses count
- `chat-add-first-message`: assumptions_present failed: an assumption of a BarChart holds a number that looks like data
- `shop-customer-order-totals`: any_of failed: [1] result_values: 60 rows, expected 61; [2] result_values: the rows differ from the expected values

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |
| check:assumptions_present | 1 |
| check:uses_aggregation | 1 |

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 | 2 |

## Merged names

- `shop-customer-order-totals`: 1 of 3 runs merge rows that share a label
