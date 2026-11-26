# Paneloom eval report

Provider: openai-compatible (unknown)
Mode: execute
Pass rate: 80.0% (24/30 runs, 5 errored)
Tier simple: 5/10

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | error | 2/3 | 1 | 0/0 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 5/5 |
| crm-top-5-deals | table | crm | passed | 3/3 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | error | 2/3 | 1 | 0/0 |
| crm-created-in-month | filters | crm | passed | 3/3 | 1 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | error | 2/3 | 1 | 0/0 |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | error | 2/3 | 1 | 0/0 |
| shop-customer-order-totals | table | shop | failed | 1/3 | 2 | 5/6 |

## Failures

- `crm-total-leads`: error provider_http_error 429: The model server answered with an error status.
- `infra-top-3-cpu-hosts`: error provider_http_error 429: The model server answered with an error status.
- `infra-three-kpis`: error provider_http_error 429: The model server answered with an error status.
- `chat-add-first-message`: error provider_http_error 429: The model server answered with an error status.
- `shop-customer-order-totals`: any_of failed: [1] result_values: 100 rows, expected 61; [2] result_values: 100 rows, expected 60

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 | 5 |
