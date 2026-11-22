# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 100.0% (30/30 runs)
Tier medium: 5/5, catalog up to 10809 chars (~3603 tokens of 8192, the smallest local context the selection prompt must fit)
Tier heavy: 1/1, catalog up to 19998 chars (~6666 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| erp-open-work-orders | kpi | erp | passed | 5/5 | 1 | 8/8 |
| erp-spend-by-supplier-country | comparison | erp | passed | 5/5 | 1 | 5/5 |
| erp-stock-by-warehouse | comparison | erp | passed | 5/5 | 1 | 9/9 |
| erp-chat-add-work-orders | chat | erp | passed | 5/5 | 1 | 9/9 |
| erp-unanswerable-satisfaction | unanswerable | erp | passed | 5/5 | 0 | 1/1 |
| ent-unanswerable-carbon | unanswerable | enterprise | passed | 5/5 | 0 | 1/1 |
