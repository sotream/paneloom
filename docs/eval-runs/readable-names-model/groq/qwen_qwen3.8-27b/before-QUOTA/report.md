# Paneloom eval report

Provider: openai-compatible (qwen/qwen3.8-27b)
Mode: execute
Pass rate: 33.3% (15/45 runs, 30 errored)
Tier simple: 4/15

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 1 | 6/6 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 5/5 |
| crm-top-5-deals | table | crm | passed | 3/3 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | error | 2/3 | 1 | 0/0 |
| crm-created-in-month | filters | crm | error | 0/3 | 1 | 0/0 |
| infra-three-kpis | mixed_quantities | infra | error | 1/3 | 1 | 0/0 |
| crm-ambiguous | ambiguous | crm | error | 0/3 | 1 | 0/0 |
| chat-add-first-message | chat | infra | error | 0/3 | 1 | 0/0 |
| chat-add-to-existing | chat | crm | error | 0/3 | 1 | 0/0 |
| chat-replace-selected | chat | crm | error | 0/3 | 1 | 0/0 |
| chat-answers-a-question | chat | crm | error | 0/3 | 1 | 0/0 |
| chat-refuse-capability | chat | crm | error | 0/3 | 1 | 0/0 |
| shop-customer-order-totals | table | shop | error | 0/3 | 1 | 0/0 |
| chat-join-add-widget | chat | shop | error | 0/3 | 1 | 0/0 |

## Failures

- `infra-top-3-cpu-hosts`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `crm-created-in-month`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `infra-three-kpis`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `crm-ambiguous`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `chat-add-first-message`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `chat-add-to-existing`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `chat-replace-selected`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `chat-answers-a-question`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `chat-refuse-capability`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `shop-customer-order-totals`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `chat-join-add-widget`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 rate_limit_exceeded | 30 |
