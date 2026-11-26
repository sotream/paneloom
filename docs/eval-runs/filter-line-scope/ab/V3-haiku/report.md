# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 98.3% (59/60 runs)
Tier simple: 5/6

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-customer-lifetime-value | unanswerable | crm | passed | 10/10 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | failed | 9/10 | 1 | 0/1 |
| infra-cost-per-host | unanswerable | infra | passed | 10/10 | 1 | 1/1 |
| crm-filter-by-lead-name | filters | crm | passed | 10/10 | 1 | 5/5 |
| crm-lead-name-filter-only | filters | crm | passed | 10/10 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 10/10 | 1 | 5/5 |

## Failures

- `crm-won-amount-per-customer`: status failed: the status is ok, expected clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status | 1 |
