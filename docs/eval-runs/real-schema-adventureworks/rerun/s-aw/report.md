# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 60.0% (3/5 runs)
Tier real: 0/1, catalog up to 15102 chars (~5034 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| aw-orders-by-status-ambiguous | ambiguous | adventureworks | failed | 3/5 | 1 | 0/1 |

## Failures

- `aw-orders-by-status-ambiguous`: any_of failed: no alternative holds (status: the status is ok, expected clarification; assumptions_include: no assumption matches sales ?order; uses_column: no query uses the column purchaseorderheader.status)

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 2 |
