# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 80.0% (4/5 runs)
Tier simple: 0/1

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-funnel-by-stage | comparison | crm | failed | 4/5 | 1 | 4/5 |

## Failures

- `crm-funnel-by-stage`: uses_aggregation failed: no measure uses count

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_aggregation | 1 |
