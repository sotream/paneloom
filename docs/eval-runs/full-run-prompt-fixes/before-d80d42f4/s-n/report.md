# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 98.2% (54/55 runs)
Tier medium: 5/5, catalog up to 10936 chars (~3646 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 5/6, catalog up to 19996 chars (~6666 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 2 | 8/8 |
| erp-spend-by-supplier-country | comparison | erp | passed | 5/5 | 2 | 4/4 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 2 | 9/9 |
| erp-chat-add-work-orders | chat | erp | passed | 5/5 | 1 | 10/10 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 6/6 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | passed | 5/5 | 1 | 10/10 |
| ent-chat-add-tickets-by-priority | chat | enterprise | failed | 4/5 | 1 | 6/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |

## Skipped (offline only)

- `erp-fallback-filter`
- `ent-fallback-timeout`

## Failures

- `ent-chat-add-tickets-by-priority`: any_of failed: [1] selection_chosen_includes: the model did not choose sup_tickets (selection by model); [2] added_groups_by: no added widget groups by rpt_ticket_priority.priority

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |
