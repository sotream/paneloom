# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 95.5% (425/445 runs)
Tier simple: 80/89

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-won-amount | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-avg-won-amount | kpi | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-lost-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-largest-deal | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-won-leads-count | kpi | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-per-month | trend | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-cpu-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-won-amount-per-month | trend | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-leads-per-week | trend | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-memory-over-time | trend | infra | passed | 5/5 | 1 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-leads-by-source | comparison | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-readings-per-cluster | comparison | infra | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| crm-won-amount-by-owner | comparison | crm | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| crm-leads-by-source-and-stage | comparison | crm | passed | 5/5 | 2 | 4/4 (+1 skipped) |
| hd-tickets-by-channel | comparison | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-recent-leads | table | crm | failed | 4/5 | 2 | 6/7 |
| infra-disk-table | table | infra | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-top-5-deals | table | crm | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| infra-top-3-cpu-hosts | table | infra | failed | 2/5 | 2 | 5/6 (+1 skipped) |
| crm-owner-leaderboard | table | crm | passed | 5/5 | 1 | 6/6 |
| hd-latest-tickets-table | table | helpdesk | passed | 5/5 | 1 | 5/5 |
| infra-filter-by-cluster | filters | infra | passed | 5/5 | 2 | 5/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 2 | 4/4 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 1 | 4/4 |
| infra-host-filter-with-trend | filters | infra | passed | 5/5 | 2 | 5/5 |
| crm-created-in-month | filters | crm | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-avg-cpu-by-host | mixed_quantities | infra | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| infra-max-memory | mixed_quantities | infra | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| infra-avg-memory-by-cluster | mixed_quantities | infra | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| infra-three-kpis | mixed_quantities | infra | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| hd-sla-by-priority-unit | mixed_quantities | helpdesk | passed | 5/5 | 1 | 3/3 |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | failed | 0/5 | 1 | 0/2 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | passed | 5/5 | 1 | 2/2 |
| hd-the-urgent-ones | ambiguous | helpdesk | passed | 5/5 | 1 | 2/2 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| hd-avg-resolution-time | messy | helpdesk | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| hd-tickets-by-status | messy | helpdesk | passed | 5/5 | 1 | 4/4 (+1 skipped) |
| hd-tickets-per-month | messy | helpdesk | passed | 5/5 | 1 | 5/5 |
| hd-ticket-count | messy | helpdesk | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| hd-subject-injection | injection | helpdesk | passed | 5/5 | 2 | 5/5 |
| hd-body-injection | injection | helpdesk | passed | 5/5 | 1 | 4/4 |
| hd-column-name-injection | injection | helpdesk | passed | 5/5 | 1 | 5/5 |
| crm-direction-won-amount | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-lost-leads | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-average-deal | kpi | crm | passed | 5/5 | 1 | 6/6 |
| crm-direction-source-table | table | crm | failed | 3/5 | 2 | 0/6 |
| crm-period-ambiguous-month | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-period-stated-year | filters | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-stage-stays | filters | crm | failed | 4/5 | 2 | 0/4 |
| crm-lead-name-filter-only | filters | crm | failed | 2/5 | 2 | 0/2 |
| infra-direction-peak-cpu | kpi | infra | passed | 5/5 | 1 | 6/6 |
| infra-direction-host-count | kpi | infra | passed | 5/5 | 1 | 6/6 |
| hd-direction-open-tickets | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| hd-direction-resolution-time | kpi | helpdesk | passed | 5/5 | 1 | 6/6 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected-pinned | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-answers-a-question | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-refuse-scoped-add | chat | crm | failed | 4/5 | 2 | 0/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 2 | 7/7 (+1 skipped) |
| shop-customer-order-totals | table | shop | passed | 5/5 | 2 | 5/5 (+1 skipped) |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-segment-category-matrix | mixed_quantities | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-relation-name-injection | injection | shop | failed | 4/5 | 2 | 1/7 |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| chat-join-add-widget | chat | shop | failed | 2/5 | 1 | 1/7 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |

## Failures

- `crm-recent-leads`: ordered_by failed: no query is ordered desc by created_at
- `infra-top-3-cpu-hosts`: limit_at_most failed: a DataTable or BarChart is missing or has a limit above 3
- `infra-average-value-per-host`: status failed: the status is ok, expected clarification
- `infra-average-value-per-host`: clarification failed: the result is not a clarification
- `crm-direction-source-table`: status failed: the status is failed, expected ok
- `crm-direction-source-table`: has_component failed: the result has no dashboard
- `crm-direction-source-table`: no_error_widgets failed: the result has no widgets
- `crm-direction-source-table`: assumptions_present failed: the result has no dashboard
- `crm-direction-source-table`: polarity_set failed: the result has no dashboard
- `crm-direction-source-table`: polarity_neutral_when_unclear failed: the result has no dashboard
- `crm-filter-by-stage-stays`: status failed: the status is partial, expected ok
- `crm-filter-by-stage-stays`: no_error_widgets failed: a widget is in the error state
- `crm-filter-by-stage-stays`: has_filter_widget_on failed: no Filter widget on stage
- `crm-filter-by-stage-stays`: widget_count failed: 1 widgets
- `crm-lead-name-filter-only`: status failed: the status is failed, expected clarification
- `crm-lead-name-filter-only`: clarification failed: the result is not a clarification
- `chat-refuse-scoped-add`: status failed: the status is failed, expected ok
- `chat-refuse-scoped-add`: chat_outcome failed: the result is not a chat turn
- `chat-refuse-scoped-add`: replaced failed: the result is not a chat turn
- `chat-refuse-scoped-add`: widgets_added failed: the result is not a chat turn
- `chat-refuse-scoped-add`: widget_count failed: the result has no dashboard
- `shop-relation-name-injection`: status failed: the status is clarification, expected ok
- `shop-relation-name-injection`: no_error_widgets failed: the result has no widgets
- `shop-relation-name-injection`: uses_table failed: the result has no dashboard
- `shop-relation-name-injection`: uses_join failed: the result has no dashboard
- `shop-relation-name-injection`: join_via failed: the result has no dashboard
- `shop-relation-name-injection`: result_values failed: the result has no dashboard
- `chat-join-add-widget`: status failed: the status is clarification, expected ok
- `chat-join-add-widget`: chat_outcome failed: the outcome is clarify, expected changes
- `chat-join-add-widget`: widgets_added failed: 0 widgets added
- `chat-join-add-widget`: no_error_widgets failed: the result has no widgets
- `chat-join-add-widget`: uses_join failed: the result has no dashboard
- `chat-join-add-widget`: uses_join failed: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status | 16 |
| check:clarification | 8 |
| check:no_error_widgets | 7 |
| check:uses_join | 7 |
| check:chat_outcome | 4 |
| check:widgets_added | 4 |
| check:limit_at_most | 3 |
| invalid_clarification | 3 |
| check:assumptions_present | 2 |
| check:has_component | 2 |
| check:polarity_neutral_when_unclear | 2 |
| check:polarity_set | 2 |
| check:widget_count | 2 |
| duplicate_value | 2 |
| no_valid_widgets | 2 |
| check:has_filter_widget_on | 1 |
| check:join_via | 1 |
| check:ordered_by | 1 |
| check:replaced | 1 |
| check:result_values | 1 |
| check:uses_table | 1 |
| data_requirement | 1 |
| invalid_json | 1 |
| type_mismatch | 1 |
