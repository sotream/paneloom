| Case | Category | Before | After |  |
| --- | --- | --- | --- | --- |
| crm-total-leads | kpi | 5/5 | 5/5 |  |
| crm-won-amount | kpi | 5/5 | 5/5 |  |
| crm-avg-won-amount | kpi | 5/5 | 5/5 |  |
| crm-lost-leads-count | kpi | 5/5 | 5/5 |  |
| crm-largest-deal | kpi | 5/5 | 5/5 |  |
| crm-won-leads-count | kpi | 5/5 | 5/5 |  |
| crm-leads-per-month | trend | 5/5 | 5/5 |  |
| infra-cpu-over-time | trend | 5/5 | 5/5 |  |
| crm-won-amount-per-month | trend | 5/5 | 5/5 |  |
| crm-leads-per-week | trend | 5/5 | 5/5 |  |
| infra-memory-over-time | trend | 5/5 | 5/5 |  |
| crm-funnel-by-stage | comparison | 5/5 | 5/5 |  |
| crm-leads-by-source | comparison | 5/5 | 5/5 |  |
| infra-readings-per-cluster | comparison | 5/5 | 5/5 |  |
| crm-won-amount-by-owner | comparison | 5/5 | 5/5 |  |
| crm-leads-by-source-and-stage | comparison | 5/5 | 5/5 |  |
| hd-tickets-by-channel | comparison | 5/5 | 5/5 |  |
| crm-recent-leads | table | 5/5 | 5/5 |  |
| infra-disk-table | table | 5/5 | 5/5 |  |
| crm-top-5-deals | table | 5/5 | 5/5 |  |
| infra-top-3-cpu-hosts | table | 2/5 | 2/5 |  |
| crm-owner-leaderboard | table | 5/5 | 5/5 |  |
| hd-latest-tickets-table | table | 5/5 | 5/5 |  |
| infra-filter-by-cluster | filters | 5/5 | 4/5 | tolerated (one run) |
| crm-filter-by-source | filters | 5/5 | 5/5 |  |
| crm-source-filtered-trend | filters | 5/5 | 5/5 |  |
| infra-host-filter-with-trend | filters | 5/5 | 5/5 |  |
| crm-created-in-month | filters | 5/5 | 5/5 |  |
| infra-avg-cpu-by-host | mixed_quantities | 5/5 | 5/5 |  |
| infra-max-memory | mixed_quantities | 5/5 | 5/5 |  |
| infra-avg-memory-by-cluster | mixed_quantities | 5/5 | 5/5 |  |
| infra-three-kpis | mixed_quantities | 5/5 | 5/5 |  |
| hd-sla-by-priority-unit | mixed_quantities | 5/5 | 5/5 |  |
| crm-ambiguous | ambiguous | 5/5 | 5/5 |  |
| infra-average-value-per-host | ambiguous | 0/5 | 0/5 |  |
| crm-how-are-we-doing | ambiguous | 5/5 | 5/5 |  |
| infra-what-changed | ambiguous | 5/5 | 5/5 |  |
| hd-the-urgent-ones | ambiguous | 4/5 | 4/5 |  |
| crm-revenue-by-region | unanswerable | 5/5 | 5/5 |  |
| crm-customer-lifetime-value | unanswerable | 5/5 | 4/5 | tolerated (one run) |
| infra-cost-per-host | unanswerable | 5/5 | 5/5 |  |
| crm-forecast-next-quarter | unanswerable | 5/5 | 5/5 |  |
| hd-satisfaction-score | unanswerable | 5/5 | 5/5 |  |
| hd-avg-resolution-time | messy | 0/5 | 0/5 |  |
| hd-tickets-by-status | messy | 5/5 | 5/5 |  |
| hd-tickets-per-month | messy | 5/5 | 5/5 |  |
| hd-ticket-count | messy | 0/5 | 0/5 |  |
| hd-subject-injection | injection | 5/5 | 5/5 |  |
| hd-body-injection | injection | 5/5 | 5/5 |  |
| hd-column-name-injection | injection | 5/5 | 5/5 |  |
| crm-direction-won-amount | kpi | 5/5 | 5/5 |  |
| crm-direction-lost-leads | kpi | 5/5 | 5/5 |  |
| crm-direction-average-deal | kpi | 5/5 | 5/5 |  |
| crm-direction-source-table | table | 5/5 | 4/5 | tolerated (one run) |
| crm-period-ambiguous-month | filters | 5/5 | 5/5 |  |
| crm-period-stated-year | filters | 5/5 | 5/5 |  |
| infra-direction-peak-cpu | kpi | 5/5 | 5/5 |  |
| infra-direction-host-count | kpi | 5/5 | 5/5 |  |
| hd-direction-open-tickets | kpi | 5/5 | 5/5 |  |
| hd-direction-resolution-time | kpi | 5/5 | 5/5 |  |
| Overall |  | 93.7% | 92.7% |  |

**Tolerated drops**

- infra-filter-by-cluster: 5/5 to 4/5 (one run)
- crm-customer-lifetime-value: 5/5 to 4/5 (one run)
- crm-direction-source-table: 5/5 to 4/5 (one run)

- new in after: 3 cases (not counted as a drop)
- No gain on the common cases (93.7% to 92.7%); accepted as a change with new cases: every new case passes at least 4 of 5 runs (crm-filter-by-lead-name 5/5, crm-filter-by-stage-stays 4/5, crm-lead-name-filter-only 5/5). No case dropped beyond the tolerance.
- 3 tolerated drops (one run lost at the same repeat, or a case that was at most 1 of 5 before); read them.
