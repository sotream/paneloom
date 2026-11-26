# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 100.0% (45/45 runs)
Tier simple: 15/15

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-total-leads | kpi | crm | passed | 3/3 | 2 | 6/6 |
| crm-leads-per-month | trend | crm | passed | 3/3 | 2 | 5/5 |
| crm-funnel-by-stage | comparison | crm | passed | 3/3 | 1 | 5/5 |
| crm-top-5-deals | table | crm | passed | 3/3 | 1 | 6/6 |
| infra-top-3-cpu-hosts | table | infra | passed | 3/3 | 1 | 7/7 |
| crm-created-in-month | filters | crm | passed | 3/3 | 1 | 6/6 |
| infra-three-kpis | mixed_quantities | infra | passed | 3/3 | 1 | 7/7 |
| crm-ambiguous | ambiguous | crm | passed | 3/3 | 1 | 2/2 |
| chat-add-first-message | chat | infra | passed | 3/3 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 3/3 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 3/3 | 1 | 7/7 |
| chat-answers-a-question | chat | crm | passed | 3/3 | 2 | 6/6 |
| chat-refuse-capability | chat | crm | passed | 3/3 | 1 | 5/5 |
| shop-customer-order-totals | table | shop | passed | 3/3 | 1 | 6/6 |
| chat-join-add-widget | chat | shop | passed | 3/3 | 1 | 1/1 |
