# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: static
Pass rate: 100.0% (145/145 runs)
Tier simple: 26/26
Tier medium: 1/1, catalog up to 10936 chars (~3646 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 1/1, catalog up to 19980 chars (~6660 tokens of 8192, the smallest local context the selection prompt must fit)
Tier real: 1/1, catalog up to 15252 chars (~5084 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| infra-filter-by-cluster | filters | infra | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-source | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-source-filtered-trend | filters | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| infra-host-filter-with-trend | filters | infra | passed | 5/5 | 1 | 5/5 |
| crm-created-in-month | filters | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-ambiguous | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-average-value-per-host | ambiguous | infra | passed | 5/5 | 1 | 3/3 |
| crm-how-are-we-doing | ambiguous | crm | passed | 5/5 | 1 | 2/2 |
| infra-what-changed | ambiguous | infra | passed | 5/5 | 1 | 2/2 |
| crm-revenue-by-region | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-customer-lifetime-value | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| crm-won-amount-per-customer | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| infra-cost-per-host | unanswerable | infra | passed | 5/5 | 1 | 1/1 |
| crm-forecast-next-quarter | unanswerable | crm | passed | 5/5 | 1 | 1/1 |
| hd-satisfaction-score | unanswerable | helpdesk | passed | 5/5 | 1 | 1/1 |
| crm-period-ambiguous-month | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-period-stated-year | filters | crm | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| crm-filter-by-lead-name | filters | crm | passed | 5/5 | 1 | 5/5 |
| crm-filter-by-stage-stays | filters | crm | passed | 5/5 | 1 | 6/6 |
| crm-lead-name-filter-only | filters | crm | passed | 5/5 | 1 | 2/2 |
| hd-filter-by-ticket-number | filters | helpdesk | passed | 5/5 | 1 | 5/5 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-average-value-asks | chat | infra | passed | 5/5 | 1 | 4/4 |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |
| aw-unanswerable-web-traffic | unanswerable | adventureworks | passed | 5/5 | 0 | 1/1 |
