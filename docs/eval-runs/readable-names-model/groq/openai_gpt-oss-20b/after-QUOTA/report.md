# Paneloom eval report

Provider: openai-compatible (unknown)
Mode: execute
Pass rate: 0.0% (0/45 runs, 44 errored)
Tier simple: 0/15

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | error | 0/3 | 1 | 0/0 |
| crm-leads-per-month | trend | crm | error | 0/3 | 1 | 0/0 |
| crm-funnel-by-stage | comparison | crm | error | 0/3 | 1 | 0/0 |
| crm-top-5-deals | table | crm | failed | 0/3 | 1 | 3/6 |
| infra-top-3-cpu-hosts | table | infra | error | 0/3 | 1 | 0/0 |
| crm-created-in-month | filters | crm | error | 0/3 | 1 | 0/0 |
| infra-three-kpis | mixed_quantities | infra | error | 0/3 | 1 | 0/0 |
| crm-ambiguous | ambiguous | crm | error | 0/3 | 1 | 0/0 |
| chat-add-first-message | chat | infra | error | 0/3 | 1 | 0/0 |
| chat-add-to-existing | chat | crm | error | 0/3 | 1 | 0/0 |
| chat-replace-selected | chat | crm | error | 0/3 | 1 | 0/0 |
| chat-answers-a-question | chat | crm | error | 0/3 | 1 | 0/0 |
| chat-refuse-capability | chat | crm | error | 0/3 | 1 | 0/0 |
| shop-customer-order-totals | table | shop | error | 0/3 | 1 | 0/0 |
| chat-join-add-widget | chat | shop | error | 0/3 | 1 | 0/0 |

## Failures

- `crm-total-leads`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `crm-leads-per-month`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `crm-funnel-by-stage`: error provider_http_error 429 rate_limit_exceeded: The model server answered with an error status.
- `crm-top-5-deals`: has_component failed: 0 DataTable widgets, expected at least 1
- `crm-top-5-deals`: limit_at_most failed: a DataTable is missing or shows more than 5 rows
- `crm-top-5-deals`: result_row_count failed: no DataTable widget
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

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:has_component | 1 |
| check:limit_at_most | 1 |
| check:result_row_count | 1 |

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 rate_limit_exceeded | 44 |
