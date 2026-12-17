# Paneloom eval report

Provider: anthropic (claude-haiku-5-5)
Mode: execute
Pass rate: 90.0% (54/60 runs)
Tier simple: 7/12

| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| sd-mrr-by-month | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-paying-accounts-now | kpi | saas-daily | failed | 3/5 | 1 | 5/6 |
| sd-month-end-by-region | comparison | saas-daily | failed | 4/5 | 1 | 6/7 |
| sd-paying-accounts-by-plan | comparison | saas-daily | failed | 4/5 | 1 | 6/7 |
| sd-mrr-by-quarter | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-mrr-kpi | kpi | saas-daily | failed | 4/5 | 1 | 5/6 |
| sd-paying-accounts-by-month | trend | saas-daily | failed | 4/5 | 1 | 6/7 |
| sd-signups-by-month | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-revenue-booked-by-quarter | trend | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-signups-by-region | comparison | saas-daily | passed | 5/5 | 1 | 7/7 |
| sd-revenue-booked-total | kpi | saas-daily | passed | 5/5 | 1 | 6/6 |
| sd-signups-and-mrr-by-month | comparison | saas-daily | passed | 5/5 | 1 | 6/6 |

## Failures

- `sd-paying-accounts-now`: snapshot_choice_line failed: no assumption names the last day and what the measure was summed over
- `sd-month-end-by-region`: snapshot_choice_line failed: no assumption names the last day and what the measure was summed over
- `sd-paying-accounts-by-plan`: snapshot_choice_line failed: no assumption names the last day and what the measure was summed over
- `sd-mrr-kpi`: snapshot_choice_line failed: no assumption names the last day and what the measure was summed over
- `sd-paying-accounts-by-month`: snapshot_choice_line failed: no assumption names the last day and what the measure was summed over

## Issue codes in failed runs

| Code | Count |
| --- | --- |
| check:snapshot_choice_line | 6 |
