# Paneloom eval report

Provider: anthropic (claude-sonnet-5-5)
Mode: execute
Pass rate: 100.0% (25/25 runs)
Tier heavy: 5/5, catalog up to 20000 chars (~6667 tokens of 8192, the smallest local context the selection prompt must fit)

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| ent-web-orders-per-month | trend | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-shipments-by-carrier | comparison | enterprise | passed | 5/5 | 1 | 5/5 |
| ent-overtime-by-department | comparison | enterprise | passed | 5/5 | 1 | 10/10 |
| ent-chat-add-tickets-by-priority | chat | enterprise | passed | 5/5 | 1 | 7/7 |
| ent-view-account-revenue | comparison | enterprise | passed | 5/5 | 1 | 8/8 |
