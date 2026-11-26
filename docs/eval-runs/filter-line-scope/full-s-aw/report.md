# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 98.3% (59/60 runs)
Tier real: 11/12, catalog up to 15254 chars (~5085 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| aw-order-count-smoke | kpi | adventureworks | passed | 5/5 | 1 | 6/6 |
| aw-revenue-by-territory | comparison | adventureworks | passed | 5/5 | 1 | 6/6 |
| aw-top-subcategories-units | comparison | adventureworks | passed | 5/5 | 1 | 10/10 |
| aw-units-by-category-too-deep | comparison | adventureworks | passed | 5/5 | 1 | 1/1 |
| aw-headcount-by-department | comparison | adventureworks | passed | 5/5 | 1 | 4/4 |
| aw-avg-list-price-by-product-line | comparison | adventureworks | passed | 5/5 | 1 | 7/7 |
| aw-orders-by-status-ambiguous | ambiguous | adventureworks | failed | 4/5 | 1 | 0/1 |
| aw-unanswerable-web-traffic | unanswerable | adventureworks | passed | 5/5 | 0 | 1/1 |
| aw-chat-add-scrap-by-reason | chat | adventureworks | passed | 5/5 | 1 | 10/10 |
| aw-top-vendors-by-spend | comparison | adventureworks | passed | 5/5 | 1 | 8/8 |
| aw-online-orders-per-month-2024 | trend | adventureworks | passed | 5/5 | 1 | 8/8 |
| aw-inventory-by-location | comparison | adventureworks | passed | 5/5 | 1 | 7/7 |

## Failures

- `aw-orders-by-status-ambiguous`: any_of failed: [1] status: the status is ok, expected clarification; [2] assumptions_include: no assumption matches sales ?order; [3] uses_column: no query uses the column purchaseorderheader.status

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |
