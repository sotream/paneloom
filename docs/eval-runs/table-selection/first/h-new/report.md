# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: static
Pass rate: 67.7% (44/65 runs)
Tier medium: 4/6, catalog up to 10718 chars (~3573 tokens of 8192)
Tier heavy: 4/7, catalog up to 20000 chars (~6667 tokens of 8192)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| erp-spend-by-supplier-country | comparison | erp | failed | 0/5 | 1 | 5/7 (+1 skipped) |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| erp-chat-add-work-orders | chat | erp | passed | 5/5 | 1 | 8/8 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| erp-fallback-filter | comparison | erp | failed | 0/5 | 1 | 4/5 |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 7/7 (+1 skipped) |
| ent-shipments-by-carrier | comparison | enterprise | failed | 4/5 | 1 | 3/6 (+1 skipped) |
| ent-overtime-by-department | comparison | enterprise | failed | 0/5 | 1 | 6/8 (+1 skipped) |
| ent-chat-add-tickets-by-priority | chat | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 6/6 (+1 skipped) |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |
| ent-fallback-timeout | comparison | enterprise | failed | 0/5 | 1 | 5/6 (+1 skipped) |

## Failures

- `erp-spend-by-supplier-country`: uses_table failed: not every widget uses the table purchase_order_lines
- `erp-spend-by-supplier-country`: uses_join failed: no query joins purchase_orders
- `erp-fallback-filter`: selection_via failed: the selection was by model, expected filter
- `ent-shipments-by-carrier`: uses_table failed: not every widget uses the table wh_shipments
- `ent-shipments-by-carrier`: uses_join failed: no query joins wh_carriers
- `ent-shipments-by-carrier`: selection_includes failed: the selection lacks wh_shipments, wh_carriers
- `ent-overtime-by-department`: uses_table failed: not every widget uses the table hr_employee_snapshot
- `ent-overtime-by-department`: uses_column failed: no query uses the column hr_employee_snapshot.overtime_hours
- `ent-fallback-timeout`: selection_via failed: the selection was by model, expected filter

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:uses_table | 11 |
| check:selection_via | 10 |
| check:uses_join | 6 |
| check:uses_column | 5 |
| check:selection_includes | 1 |
