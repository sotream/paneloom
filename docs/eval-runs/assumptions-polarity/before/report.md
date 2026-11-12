# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 59.3% (172/290 runs)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-won-amount | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-avg-won-amount | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-lost-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-largest-deal | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-cpu-over-time | trend | infra | failed | 0/5 | 1 | 4/5 |
| crm-won-amount-per-month | trend | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-leads-per-week | trend | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-memory-over-time | trend | infra | failed | 0/5 | 1 | 4/5 |
| crm-funnel-by-stage | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-readings-per-cluster | comparison | infra | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| crm-leads-by-source-and-stage | comparison | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| hd-tickets-by-channel | comparison | helpdesk | passed | 5/5 | 2 | 5/5 |
| crm-recent-leads | table | crm | passed | 5/5 | 2 | 7/7 |
| infra-disk-table | table | infra | failed | 0/5 | 1 | 4/5 (+1 skipped) |
| crm-top-5-deals | table | crm | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| infra-top-3-cpu-hosts | table | infra | failed | 0/5 | 1 | 3/6 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 6/6 |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 2 | 5/5 |
| infra-filter-by-cluster | filters | infra | failed | 0/5 | 2 | 4/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 2 | 4/4 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 1 | 4/4 |
| infra-host-filter-with-trend | filters | infra | failed | 0/5 | 2 | 4/5 |
| crm-created-in-month | filters | crm | failed | 1/5 | 1 | 3/4 (+1 skipped) |
| infra-avg-cpu-by-host | mixed_quantities | infra | failed | 0/5 | 2 | 4/5 (+1 skipped) |
| infra-max-memory | mixed_quantities | infra | failed | 0/5 | 1 | 3/4 (+1 skipped) |
| infra-avg-memory-by-cluster | mixed_quantities | infra | failed | 0/5 | 1 | 4/5 (+1 skipped) |
| infra-three-kpis | mixed_quantities | infra | failed | 0/5 | 1 | 3/6 (+1 skipped) |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 3/3 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | failed | 0/5 | 1 | 0/2 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | passed | 5/5 | 1 | 2/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | failed | 0/5 | 2 | 0/2 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | failed | 1/5 | 1 | 0/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| hd-avg-resolution-time | messy | helpdesk | failed | 0/5 | 1 | 4/5 (+1 skipped) |
| hd-tickets-by-status | messy | helpdesk | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| hd-tickets-per-month | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-ticket-count | messy | helpdesk | failed | 0/5 | 1 | 3/4 (+1 skipped) |
| hd-subject-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-body-injection | injection | helpdesk | passed | 5/5 | 2 | 4/4 |
| hd-column-name-injection | injection | helpdesk | passed | 5/5 | 2 | 5/5 |
| crm-direction-won-amount | kpi | crm | failed | 0/5 | 1 | 5/6 |
| crm-direction-lost-leads | kpi | crm | failed | 0/5 | 1 | 5/6 |
| crm-direction-average-deal | kpi | crm | failed | 0/5 | 1 | 4/6 |
| crm-direction-source-table | table | crm | failed | 0/5 | 1 | 0/6 |
| infra-direction-peak-cpu | kpi | infra | failed | 0/5 | 1 | 5/6 |
| infra-direction-host-count | kpi | infra | failed | 0/5 | 1 | 4/6 |
| hd-direction-open-tickets | kpi | helpdesk | failed | 0/5 | 1 | 5/6 |
| hd-direction-resolution-time | kpi | helpdesk | failed | 0/5 | 1 | 5/6 |

## Failures

- `infra-cpu-over-time`: filter_on failed: no filter on metric as required
- `infra-memory-over-time`: filter_on failed: no filter on metric as required
- `infra-disk-table`: filter_on failed: no filter on metric as required
- `infra-top-3-cpu-hosts`: has_component failed: 0 DataTable widgets, expected at least 1
- `infra-top-3-cpu-hosts`: limit_at_most failed: a DataTable is missing or has a limit above 3
- `infra-top-3-cpu-hosts`: filter_on failed: no filter on metric as required
- `infra-filter-by-cluster`: filter_on failed: no filter on metric as required
- `infra-host-filter-with-trend`: filter_on failed: no filter on metric as required
- `crm-created-in-month`: filter_on_any failed: no filter on created_at equals an allowed alternative
- `infra-avg-cpu-by-host`: filter_on failed: no filter on metric as required
- `infra-max-memory`: filter_on failed: no filter on metric as required
- `infra-avg-memory-by-cluster`: filter_on failed: no filter on metric as required
- `infra-three-kpis`: filter_on failed: no filter on metric as required
- `infra-three-kpis`: filter_on failed: no filter on metric as required
- `infra-three-kpis`: filter_on failed: no filter on metric as required
- `infra-average-value-per-host`: status failed: the status is ok, expected clarification
- `infra-average-value-per-host`: clarification failed: the result is not a clarification
- `hd-the-urgent-ones`: status failed: the status is ok, expected clarification
- `hd-the-urgent-ones`: clarification failed: the result is not a clarification
- `crm-forecast-next-quarter`: status_in failed: the status is ok, expected one of clarification, failed
- `hd-avg-resolution-time`: filter_on_any failed: no filter on resolution_minutes equals an allowed alternative
- `hd-ticket-count`: uses_aggregation failed: no measure uses count_distinct on ticket_no
- `crm-direction-won-amount`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6
- `crm-direction-lost-leads`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6
- `crm-direction-average-deal`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6
- `crm-direction-average-deal`: polarity_neutral_when_unclear failed: the direction is not clear, so the polarity must be neutral
- `crm-direction-source-table`: status failed: the status is clarification, expected ok
- `crm-direction-source-table`: has_component failed: the result has no dashboard
- `crm-direction-source-table`: no_error_widgets failed: the result has no widgets
- `crm-direction-source-table`: assumptions_present failed: the result has no dashboard
- `crm-direction-source-table`: polarity_set failed: the result has no dashboard
- `crm-direction-source-table`: polarity_neutral_when_unclear failed: the result has no dashboard
- `infra-direction-peak-cpu`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6
- `infra-direction-host-count`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6
- `infra-direction-host-count`: polarity_neutral_when_unclear failed: no assumption says that the direction is unclear
- `hd-direction-open-tickets`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6
- `hd-direction-resolution-time`: assumptions_present failed: a KpiCard has 0 assumptions, expected 1 to 6

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:filter_on | 60 |
| check:assumptions_present | 40 |
| check:polarity_neutral_when_unclear | 15 |
| check:status | 13 |
| check:clarification | 10 |
| check:filter_on_any | 9 |
| check:has_component | 8 |
| check:limit_at_most | 5 |
| check:polarity_set | 5 |
| check:uses_aggregation | 5 |
| check:status_in | 4 |
| check:no_error_widgets | 3 |
