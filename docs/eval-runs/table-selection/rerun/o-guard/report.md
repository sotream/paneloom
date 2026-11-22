# Paneloom eval report

Provider: anthropic (claude-opus-5-5)
Mode: static
Pass rate: 96.0% (120/125 runs)
Tier simple: 24/25

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| crm-customer-lifetime-value | unanswerable | crm | failed | 0/5 | 1 | 0/1 |
| chat-add-first-message | chat | infra | passed | 5/5 | 1 | 10/10 |
| chat-add-to-existing | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-replace-selected | chat | crm | passed | 5/5 | 1 | 7/7 |
| chat-answers-a-question | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-missing-column-no-candidate | chat | crm | passed | 5/5 | 1 | 3/3 |
| chat-person-means-owner | chat | crm | passed | 5/5 | 1 | 1/1 |
| chat-refuse-capability | chat | crm | passed | 5/5 | 1 | 5/5 |
| chat-propose-remove | chat | crm | passed | 5/5 | 1 | 6/6 |
| chat-clarify-vague | chat | crm | passed | 5/5 | 1 | 3/3 |
| shop-revenue-by-region | comparison | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-top-customers-table | table | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-revenue-by-category | comparison | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-avg-customer-age-by-status | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-orders-by-city-ambiguous | ambiguous | shop | passed | 5/5 | 1 | 1/1 |
| shop-headcount-per-manager | comparison | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-customer-order-totals | table | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| shop-revenue-by-card-brand | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-orders-per-audit-kind | unanswerable | shop | passed | 5/5 | 1 | 2/2 |
| shop-eu-revenue-filter | filters | shop | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| shop-segment-category-matrix | mixed_quantities | shop | passed | 5/5 | 1 | 8/8 (+1 skipped) |
| shop-relation-name-injection | injection | shop | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| shop-order-count-no-join | kpi | shop | passed | 5/5 | 1 | 5/5 (+1 skipped) |
| chat-join-add-widget | chat | shop | passed | 5/5 | 1 | 1/1 |
| chat-join-replace-selected | chat | shop | passed | 5/5 | 1 | 7/7 |

## Failures

- `crm-customer-lifetime-value`: status_in failed: the status is ok, expected one of clarification, failed

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:status_in | 5 |
