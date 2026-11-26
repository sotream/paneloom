# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 98.2% (54/55 runs)
Tier medium: 4/5, catalog up to 10936 chars (~3646 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 6/6, catalog up to 19996 chars (~6666 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 1 | 8/8 |
| erp-spend-by-supplier-country | comparison | erp | passed | 5/5 | 1 | 4/4 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| erp-chat-add-work-orders | chat | erp | failed | 4/5 | 1 | 3/10 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 6/6 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | passed | 5/5 | 1 | 10/10 |
| ent-chat-add-tickets-by-priority | chat | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |

## Skipped (offline only)

- `erp-fallback-filter`
- `ent-fallback-timeout`

## Failures

- `erp-chat-add-work-orders`: status failed: the status is clarification, expected ok
- `erp-chat-add-work-orders`: chat_outcome failed: the outcome is clarify, expected changes
- `erp-chat-add-work-orders`: widgets_added failed: 0 widgets added
- `erp-chat-add-work-orders`: no_error_widgets failed: the result has no widgets
- `erp-chat-add-work-orders`: uses_column failed: the result has no dashboard
- `erp-chat-add-work-orders`: filter_on failed: the result has no dashboard
- `erp-chat-add-work-orders`: uses_bucket failed: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:chat_outcome | 1 |
| check:filter_on | 1 |
| check:no_error_widgets | 1 |
| check:status | 1 |
| check:uses_bucket | 1 |
| check:uses_column | 1 |
| check:widgets_added | 1 |
