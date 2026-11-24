# Paneloom eval report

Provider: anthropic (claude-opus-5-5)
Mode: static
Pass rate: 96.5% (304/315 runs)
Tier simple: 60/63

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-won-amount | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-avg-won-amount | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-lost-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-cpu-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-per-month | trend | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-leads-per-week | trend | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-memory-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| crm-leads-by-source-and-stage | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| hd-tickets-by-channel | comparison | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-disk-table | table | infra | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-top-5-deals | table | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-filter-by-cluster | filters | infra | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 1 | 4/4 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 1 | 4/4 |
| infra-host-filter-with-trend | filters | infra | passed | 5/5 | 1 | 5/5 |
| crm-created-in-month | filters | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-max-memory | mixed_quantities | infra | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-avg-memory-by-cluster | mixed_quantities | infra | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| infra-three-kpis | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | passed | 5/5 | 1 | 2/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | failed | 0/5 | 1 | 0/2 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| hd-avg-resolution-time | messy | helpdesk | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| hd-tickets-by-status | messy | helpdesk | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| hd-tickets-per-month | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| hd-subject-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-body-injection | injection | helpdesk | passed | 5/5 | 1 | 4/4 |
| hd-column-name-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-direction-won-amount | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-lost-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-average-deal | kpi | crm | failed | 0/5 | 1 | 5/6 |
| crm-period-ambiguous-month | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-period-stated-year | filters | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-stage-stays | filters | crm | passed | 5/5 | 1 | 4/4 |
| infra-direction-peak-cpu | kpi | infra | failed | 4/5 | 1 | 5/6 |
| infra-direction-host-count | kpi | infra | passed | 5/5 | 1 | 6/6 |
| hd-direction-open-tickets | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| hd-direction-resolution-time | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected-pinned | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-answers-a-question | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |

## Failures

- `hd-the-urgent-ones`: status failed: the status is ok, expected clarification
- `hd-the-urgent-ones`: clarification failed: the result is not a clarification
- `crm-direction-average-deal`: polarity_neutral_when_unclear failed: the direction is not clear, so the polarity must be neutral
- `infra-direction-peak-cpu`: assumptions_present failed: an assumption of a KpiCard holds a number that looks like data

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:clarification | 5 |
| check:polarity_neutral_when_unclear | 5 |
| check:status | 5 |
| check:assumptions_present | 1 |
