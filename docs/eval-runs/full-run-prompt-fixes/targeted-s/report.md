# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: static
Pass rate: 93.3% (14/15 runs)
Tier simple: 2/3

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-filter-by-lead-name | filters | crm | failed | 4/5 | 1 | 4/5 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |

## Failures

- `crm-filter-by-lead-name`: assumptions_include failed: no assumption matches more than 50

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:assumptions_include | 1 |
