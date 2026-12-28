# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 80.0% (4/5 runs)
Tier simple: 0/1

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-won-amount-per-customer | unanswerable | crm | failed | 4/5 | 1 | 0/1 |

## Failures

- `crm-won-amount-per-customer`: status failed: the status is ok, expected clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status | 1 |
