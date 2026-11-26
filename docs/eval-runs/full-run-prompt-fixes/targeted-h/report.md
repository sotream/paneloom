# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 96.7% (29/30 runs)
Tier simple: 5/6

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-clarify-vague | chat | crm | failed | 4/5 | 1 | 0/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |

## Failures

- `chat-clarify-vague`: status failed: the status is ok, expected clarification
- `chat-clarify-vague`: chat_outcome failed: the outcome is message, expected clarify
- `chat-clarify-vague`: clarification failed: the result is not a clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:chat_outcome | 1 |
| check:clarification | 1 |
| check:status | 1 |
