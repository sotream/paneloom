# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 80.0% (8/10 runs)
Tier simple: 1/2

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-won-amount-per-customer | unanswerable | crm | failed | 3/5 | 1 | 0/1 |
| rules-no-assumption | filters | helpdesk | passed | 5/5 | 1 | 6/6 |

## Failures

- `crm-won-amount-per-customer`: status failed: the status is ok, expected clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status | 2 |
