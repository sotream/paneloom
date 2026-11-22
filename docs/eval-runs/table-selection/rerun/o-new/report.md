# Paneloom eval report

Provider: anthropic (claude-opus-5-5)
Mode: execute
Pass rate: 81.8% (45/55 runs)
Tier medium: 5/5, catalog up to 10718 chars (~3573 tokens of 8192)
Tier heavy: 4/6, catalog up to 20000 chars (~6667 tokens of 8192)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 1 | 8/8 |
| erp-spend-by-supplier-country | comparison | erp | passed | 5/5 | 1 | 5/5 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| erp-chat-add-work-orders | chat | erp | passed | 5/5 | 1 | 9/9 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | failed | 0/5 | 1 | 9/10 |
| ent-chat-add-tickets-by-priority | chat | enterprise | failed | 0/5 | 1 | 6/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 1 | 1/1 |

## Skipped (offline only)

- `erp-fallback-filter`
- `ent-fallback-timeout`

## Failures

- `ent-overtime-by-department`: selection_chosen_includes failed: the model did not choose hr_employee_snapshot (selection by filter)
- `ent-chat-add-tickets-by-priority`: any_of failed: no alternative holds (selection_chosen_includes: the model did not choose sup_tickets (selection by model); added_groups_by: no added widget groups by rpt_ticket_priority.priority)

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 5 |
| check:selection_chosen_includes | 5 |
