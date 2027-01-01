# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 99.2% (119/120 runs)
Tier simple: 13/13
Tier medium: 4/5, catalog up to 10936 chars (~3646 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 6/6, catalog up to 19996 chars (~6666 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 1 | 8/8 |
| erp-spend-by-supplier-country | comparison | erp | failed | 4/5 | 1 | 0/4 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| erp-chat-add-work-orders | chat | erp | passed | 5/5 | 1 | 10/10 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 6/6 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | passed | 5/5 | 1 | 10/10 |
| ent-chat-add-tickets-by-priority | chat | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |
| sd-mrr-by-month | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-paying-accounts-now | kpi | saas-daily | passed | 5/5 | 1 | 6/6 |
| sd-month-end-by-region | comparison | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-paying-accounts-by-plan | comparison | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-mrr-by-quarter | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-mrr-kpi | kpi | saas-daily | passed | 5/5 | 1 | 6/6 |
| sd-paying-accounts-by-month | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-signups-by-month | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-revenue-booked-by-quarter | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-signups-by-region | comparison | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-revenue-booked-total | kpi | saas-daily | passed | 5/5 | 1 | 6/6 |
| sd-signups-and-mrr-by-month | comparison | saas-daily | passed | 5/5 | 1 | 6/6 |
| chat-top-plans-no-rows | chat | saas-daily | passed | 5/5 | 1 | 4/4 |

## Skipped (offline only)

- `erp-fallback-filter`
- `ent-fallback-timeout`

## Failures

- `erp-spend-by-supplier-country`: status failed: the status is clarification, expected ok
- `erp-spend-by-supplier-country`: no_error_widgets failed: the result has no widgets
- `erp-spend-by-supplier-country`: has_component failed: the result has no dashboard
- `erp-spend-by-supplier-country`: any_of failed: [1] uses_table: the result has no dashboard; [2] uses_table: the result has no dashboard; [3] uses_table: the result has no dashboard; [4] uses_table: the result has no dashboard

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:any_of | 1 |
| check:has_component | 1 |
| check:no_error_widgets | 1 |
| check:status | 1 |
