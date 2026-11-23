# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: static
Pass rate: 100.0% (85/85 runs)
Tier simple: 17/17

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 6/6 |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 3/3 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | passed | 5/5 | 1 | 3/3 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
