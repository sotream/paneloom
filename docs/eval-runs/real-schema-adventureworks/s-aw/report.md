# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 88.3% (53/60 runs)
Tier real: 10/12, catalog up to 15127 chars (~5043 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| aw-order-count-smoke | kpi | adventureworks | passed | 5/5 | 1 | 6/6 |
| aw-revenue-by-territory | comparison | adventureworks | passed | 5/5 | 1 | 6/6 |
| aw-top-subcategories-units | comparison | adventureworks | passed | 5/5 | 1 | 10/10 |
| aw-units-by-category-too-deep | comparison | adventureworks | passed | 5/5 | 2 | 1/1 |
| aw-headcount-by-department | comparison | adventureworks | passed | 5/5 | 1 | 4/4 |
| aw-avg-list-price-by-product-line | comparison | adventureworks | passed | 5/5 | 1 | 7/7 |
| aw-orders-by-status-ambiguous | ambiguous | adventureworks | failed | 1/5 | 1 | 0/2 |
| aw-unanswerable-web-traffic | unanswerable | adventureworks | passed | 5/5 | 0 | 1/1 |
| aw-chat-add-scrap-by-reason | chat | adventureworks | failed | 2/5 | 1 | 9/10 |
| aw-top-vendors-by-spend | comparison | adventureworks | passed | 5/5 | 1 | 8/8 |
| aw-online-orders-per-month-2024 | trend | adventureworks | passed | 5/5 | 1 | 8/8 |
| aw-inventory-by-location | comparison | adventureworks | passed | 5/5 | 1 | 7/7 |

## Failures

- `aw-orders-by-status-ambiguous`: status failed: the status is ok, expected clarification
- `aw-orders-by-status-ambiguous`: clarification failed: the result is not a clarification
- `aw-chat-add-scrap-by-reason`: any_of failed: no alternative holds (result_values: 10 rows, expected 16; result_values: 10 rows, expected 17)

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:clarification | 4 |
| check:status | 4 |
| check:any_of | 3 |
