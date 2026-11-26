# Paneloom eval report

Provider: openai-compatible (openai/gpt-oss-20b)
Mode: execute
Pass rate: 80.0% (24/30 runs, 6 errored)
Tier simple: 7/10

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 1 | 6/6 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 5/5 |
| crm-top-5-deals | table | crm | error | 0/3 | 1 | 0/0 |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 7/7 |
| crm-created-in-month | filters | crm | passed | 3/3 | 1 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | passed | 3/3 | 1 | 7/7 |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | error | 2/3 | 2 | 0/0 |
| shop-customer-order-totals | table | shop | error | 1/3 | 1 | 0/0 |

## Failures

- `crm-top-5-deals`: error provider_http_error 400: The model server answered with an error status.
- `chat-add-first-message`: error provider_http_error 429: The model server answered with an error status.
- `shop-customer-order-totals`: error provider_http_error 429: The model server answered with an error status.

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 400 | 4 |
| provider_http_error 429 | 2 |
