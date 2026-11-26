# Paneloom eval report

Provider: openai-compatible (unknown)
Mode: execute
Pass rate: 60.0% (18/30 runs, 12 errored)
Tier simple: 4/10

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | error | 2/3 | 1 | 0/0 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 5/5 |
| crm-top-5-deals | table | crm | error | 2/3 | 2 | 0/0 |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 7/7 |
| crm-created-in-month | filters | crm | passed | 3/3 | 1 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | error | 2/3 | 2 | 0/0 |
| crm-ambiguous | ambiguous | crm | error | 0/3 | 1 | 0/0 |
| chat-add-first-message | chat | infra | error | 0/3 | 1 | 0/0 |
| shop-customer-order-totals | table | shop | error | 0/3 | 1 | 0/0 |

## Failures

- `crm-total-leads`: error provider_http_error 429: The model server answered with an error status.
- `crm-top-5-deals`: error provider_http_error 400: The model server answered with an error status.
- `infra-three-kpis`: error provider_http_error 400: The model server answered with an error status.
- `crm-ambiguous`: error provider_http_error 429: The model server answered with an error status.
- `chat-add-first-message`: error provider_http_error 429: The model server answered with an error status.
- `shop-customer-order-totals`: error provider_http_error 429: The model server answered with an error status.

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 | 10 |
| provider_http_error 400 | 2 |
