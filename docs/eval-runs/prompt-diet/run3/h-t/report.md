# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 94.1% (80/85 runs)
Tier simple: 15/17

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 6/6 |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 3/3 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | passed | 5/5 | 1 | 3/3 |
| crm-won-amount-per-customer | unanswerable | crm | failed | 4/5 | 1 | 0/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-clarify-vague | chat | crm | failed | 1/5 | 1 | 0/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |

## Failures

- `crm-won-amount-per-customer`: status_in failed: the status is ok, expected one of clarification, failed
- `chat-clarify-vague`: status failed: the status is ok, expected clarification
- `chat-clarify-vague`: chat_outcome failed: the outcome is message, expected clarify
- `chat-clarify-vague`: clarification failed: the result is not a clarification

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:chat_outcome | 4 |
| check:clarification | 4 |
| check:status | 4 |
| check:status_in | 1 |
