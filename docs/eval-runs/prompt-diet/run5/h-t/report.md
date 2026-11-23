# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 98.5% (133/135 runs)
Tier simple: 25/27

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 6/6 |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 2 | 3/3 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | failed | 4/5 | 1 | 2/3 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected-pinned | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-answers-a-question | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| chat-join-add-widget | chat | shop | failed | 4/5 | 1 | 0/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |
| chat-join-add-by-market | chat | shop | passed | 5/5 | 1 | 8/8 |

## Failures

- `infra-average-value-per-host`: options_among failed: the option "All three, shown separately per host" is not a column of the table or a label for one
- `chat-join-add-widget`: any_of failed: no alternative holds (status: the status is clarification, expected ok; options_among: the option "Order amount (orders)" is not a column of the table or a label for one)

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |
| check:options_among | 1 |
