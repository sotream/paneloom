# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 99.0% (515/520 runs)
Tier simple: 99/104

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-won-amount | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-avg-won-amount | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-lost-leads-count | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-largest-deal | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 5/5 |
| crm-leads-per-month | trend | crm | passed | 5/5 | 1 | 5/5 |
| infra-cpu-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-per-month | trend | crm | passed | 5/5 | 1 | 5/5 |
| crm-leads-per-week | trend | crm | passed | 5/5 | 1 | 5/5 |
| infra-memory-over-time | trend | infra | passed | 5/5 | 1 | 6/6 |
| crm-funnel-by-stage | comparison | crm | passed | 5/5 | 1 | 5/5 |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 5/5 |
| infra-readings-per-cluster | comparison | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 7/7 |
| crm-leads-by-source-and-stage | comparison | crm | passed | 5/5 | 1 | 5/5 |
| hd-tickets-by-channel | comparison | helpdesk | passed | 5/5 | 1 | 8/8 |
| crm-recent-leads | table | crm | passed | 5/5 | 1 | 8/8 |
| infra-disk-table | table | infra | passed | 5/5 | 1 | 6/6 |
| crm-top-5-deals | table | crm | passed | 5/5 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 5/5 | 1 | 7/7 |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 8/8 |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-filter-by-cluster | filters | infra | passed | 5/5 | 2 | 5/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 1 | 6/6 |
| infra-host-filter-with-trend | filters | infra | passed | 5/5 | 2 | 5/5 |
| crm-created-in-month | filters | crm | passed | 5/5 | 1 | 6/6 |
| infra-avg-cpu-by-host | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 |
| infra-max-memory | mixed_quantities | infra | passed | 5/5 | 1 | 5/5 |
| infra-avg-memory-by-cluster | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | passed | 5/5 | 1 | 7/7 |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | passed | 5/5 | 1 | 3/3 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | passed | 5/5 | 1 | 2/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | passed | 5/5 | 1 | 1/1 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| hd-avg-resolution-time | messy | helpdesk | passed | 5/5 | 1 | 7/7 |
| hd-tickets-by-status | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-tickets-per-month | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 6/6 |
| hd-subject-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-body-injection | injection | helpdesk | passed | 5/5 | 1 | 4/4 |
| hd-column-name-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-direction-won-amount | kpi | crm | passed | 5/5 | 1 | 7/7 |
| crm-direction-lost-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-average-deal | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-source-table | table | crm | passed | 5/5 | 2 | 6/6 |
| crm-period-ambiguous-month | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-period-stated-year | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-stage-stays | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-direction-peak-cpu | kpi | infra | passed | 5/5 | 1 | 8/8 |
| infra-direction-host-count | kpi | infra | passed | 5/5 | 1 | 7/7 |
| hd-direction-open-tickets | kpi | helpdesk | passed | 5/5 | 1 | 7/7 |
| hd-direction-resolution-time | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected-pinned | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-answers-a-question | chat | crm | failed | 4/5 | 1 | 0/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 5/5 |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 7/7 |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 7/7 |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 1 | 8/8 |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 2 | 8/8 |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 6/6 |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 8/8 |
| shop-segment-category-matrix | comparison | shop | passed | 5/5 | 2 | 9/9 |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 7/7 |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 6/6 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |
| chat-join-add-by-market | chat | shop | passed | 5/5 | 1 | 8/8 |
| rules-filter-by-name | filters | helpdesk | failed | 4/5 | 1 | 5/6 |
| rules-group-by-column | filters | helpdesk | failed | 4/5 | 1 | 5/6 |
| rules-no-assumption | filters | helpdesk | failed | 4/5 | 1 | 4/6 |
| rules-chat-add-widget | chat | shop | passed | 5/5 | 1 | 6/6 |
| rules-no-rule-spelling-assumption | filters | helpdesk | passed | 5/5 | 2 | 4/4 |
| rules-city-flag-only | filters | shop | passed | 5/5 | 1 | 7/7 |
| rules-hidden-column | filters | helpdesk | passed | 5/5 | 1 | 4/4 |
| rules-name-not-in-values | filters | helpdesk | passed | 5/5 | 1 | 4/4 |
| billing-total-keeps-returns | kpi | billing | failed | 4/5 | 1 | 6/7 |
| billing-total-vat-mix | ambiguous | billing | passed | 5/5 | 1 | 2/2 |
| hd-first-response-by-channel | comparison | helpdesk | passed | 5/5 | 1 | 6/6 |

## Failures

- `chat-answers-a-question`: status failed: the status is clarification, expected ok
- `chat-answers-a-question`: chat_outcome failed: the outcome is clarify, expected changes
- `chat-answers-a-question`: widgets_added failed: 0 widgets added
- `chat-answers-a-question`: no_error_widgets failed: the result has no widgets
- `chat-answers-a-question`: uses_column failed: the result has no dashboard
- `chat-answers-a-question`: not_uses_column failed: the result has no dashboard
- `rules-filter-by-name`: no_spelling_assumption failed: an assumption is about the spellings of status: Counts tickets in the tickets table whose status is Open, with all its spellings counted as one.
- `rules-group-by-column`: no_spelling_assumption failed: an assumption is about the spellings of status: Tickets are grouped by the status column as stored, with no period applied.
- `rules-no-assumption`: no_spelling_assumption failed: an assumption is about the spellings of status: Status and priority are shown as stored in the helpdesk tickets table; no rows are left out.
- `rules-no-assumption`: spelling_assumption_has_column failed: an assumption about spellings names no column: Status and priority are shown as stored in the helpdesk tickets table; no rows are left out.
- `billing-total-keeps-returns`: result_scalar failed: the first value is 94834, expected 55924

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:no_spelling_assumption | 3 |
| check:chat_outcome | 1 |
| check:no_error_widgets | 1 |
| check:not_uses_column | 1 |
| check:result_scalar | 1 |
| check:spelling_assumption_has_column | 1 |
| check:status | 1 |
| check:uses_column | 1 |
| check:widgets_added | 1 |
