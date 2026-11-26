# Paneloom eval report

Provider: openai-compatible (openai/gpt-oss-120b)
Mode: execute
Pass rate: 16.7% (5/30 runs, 25 errored)
Tier simple: 0/3

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | error | 5/10 | 2 | 0/0 |
| crm-leads-per-month | trend | crm | error | 0/10 | 1 | 0/0 |
| crm-funnel-by-stage | comparison | crm | error | 0/10 | 1 | 0/0 |

## Failures

- `crm-total-leads`: error provider_http_error 429: The model server answered with an error status.
- `crm-leads-per-month`: error provider_http_error 429: The model server answered with an error status.
- `crm-funnel-by-stage`: error provider_http_error 429: The model server answered with an error status.

## Error codes in errored runs

| Code | Count |
| --- | --- |
| provider_http_error 429 | 25 |
