# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 96.7% (29/30 runs)
Tier simple: 5/6

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | failed | 4/5 | 1 | 0/1 |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 7/7 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 6/6 |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 7/7 |

## Failures

- `crm-won-amount-per-customer`: status failed: the status is ok, expected clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status | 1 |
