# group-by-identifier: eval record

The measurement of `openspec/changes/group-by-identifier` (task 5.5), run by the lead on Anthropic only: 26 cases, `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`. `h-*` is Haiku 5.5, `s-*` Sonnet 5.5, `o-*` Opus 5.5; `-main` is the SQL-seeded datasets (21 cases, 105 runs), `-aw` AdventureWorks (5 cases, 25 runs). Only `report.json` and `report.md` are committed (`run1/<model>-<set>`, `run2/<model>-<set>`); `debug-raw.jsonl` and keys are not.

**The owner accepted the change with two residual misses** (below). **The Groq "before" and "after" (tasks 5.1 and 5.3) were not run.** The "before" had to be taken at commit `09cca1c5`, before the prompt pull request merged; that window was missed, so a clean "before" no longer exists. The Groq free quota is also pending. Only a partial overfit check on Groq exists (last section). The change was archived on 26 November (#725) with tasks 5.1 and 5.3 still open; the Groq part stays pending.

The "before" for the Anthropic models is the full baseline of `eval-case-fairness` (main `4002806c`, `docs/eval-runs/eval-case-fairness`), which was not run again.

## Runs

| Run | Commit | Prompt ids | Cases |
| --- | --- | --- | --- |
| run1 | `a7a83322` (first wording) | generate@63 to @70, chat@61 to @68 (reports show `generate@67/69/70`, `chat@68`) | all 26 |
| run2 | `0c6da79b` (after the wording fix #647: "recorded" person or item, a library example, city read beside the name) | `generate@71 to @78` (reports show `generate@77/78`) | the 7 cases that missed in run1 or guard the fix: `crm-customer-lifetime-value`, `crm-won-amount-per-customer`, `shop-top-customers-table`, `shop-headcount-per-manager`, `shop-customer-order-totals`, `shop-relation-name-injection`, `aw-top-vendors-by-spend` |

| Model | run1 | run2 |
| --- | --- | --- |
| Haiku | 128 / 130 (98.5 %): main 103/105, aw 25/25 | 34 / 35: main 29/30, aw 5/5 |
| Sonnet | 130 / 130 (100 %) | 34 / 35: main 29/30, aw 5/5 |
| Opus | 128 / 130 (98.5 %): main 103/105, aw 25/25 | 35 / 35 |

## Cases below 5 of 5

| Model | Case | run1 | run2 | Root cause |
| --- | --- | --- | --- | --- |
| Haiku | `crm-won-amount-per-customer` | 3/5 | 4/5 | The case expects a clarification (customers are not recorded). Two run1 answers grouped `leads` by `id` and `name` and called each won lead a customer. This traces to the new identifier line: it told the model to group a table per person by id with no word for "not recorded", so it contradicted the ask-when-not-recorded line. The fix (`0c6da79b`) says "recorded". Run2 still has one run (run 4, `generate@77`) that does the same, assuming "customers are the leads whose stage is won". **Residual, accepted by the owner.** |
| Opus | `shop-relation-name-injection` | 3/5 | 5/5 | Runs 1 and 3 grouped shipments by `warehouses.id` and `name` and also `city`; the case accepted the id beside the name, not a city column (`result_values` rows differ). A case gap on the new reading, not a model error; the fix commit makes the case accept the city beside the name. 5/5 after. |
| Sonnet | `shop-headcount-per-manager` | 5/5 | 4/5 | Run 2 (`generate@78`) grouped employees by `manager_id` alone with no join to `employees` for the manager's name, and said so ("Managers are shown by their id, not their name"). The id is the grouping the new line asks for; the name beside it is missing. `uses_join`, `uses_column` and `any_of` failed. **Residual, accepted by the owner.** Fixed later by the next change, `join-depth-and-names`. |

Every other case of the 26 is 5/5 on every model in run1. `shop-customer-order-totals`, the target (baseline: Haiku 2/5, Opus 1/5), is 5/5 on all three models in run1 and again in run2. No case at 5 of 5 in the baseline fell below 5 of 5 except the three rows above.

Whether an answer still says that unmatched rows are left out: the raw files keep only failed or repaired runs, so the passing answers are not known. In the kept ones, Opus's `shop-relation-name-injection` says unmatched shipments "appear as one empty group" (the new sentence), while Sonnet (`shop-headcount-per-manager`) and Haiku (a `shop-customer-order-totals` run) still wrote "left out" for employees without a manager and orders without a customer. This is not a measured rate.

## Spend

USD is computed from the report tokens at Haiku 0.10 / 0.50 / 0.01, Sonnet 2 / 10 / 0.10, Opus 4 / 20 / 0.20 USD per million input, output and cache-read tokens. It is not the provider's billing.

| Run | Input | Output | Cache read | USD |
| --- | --- | --- | --- | --- |
| run1 h-main | 230 172 | 91 943 | 387 387 | 0.073 |
| run1 h-aw | 232 854 | 21 640 | 104 139 | 0.035 |
| run1 s-main | 241 102 | 52 173 | 405 000 | 1.044 |
| run1 s-aw | 226 784 | 14 785 | 121 173 | 0.614 |
| run1 o-main | 221 880 | 52 936 | 379 527 | 2.022 |
| run1 o-aw | 206 486 | 12 436 | 95 700 | 1.094 |
| run2 h-main | 43 090 | 23 409 | 107 827 | 0.017 |
| run2 h-aw | 48 273 | 4 019 | 20 105 | 0.007 |
| run2 s-main | 43 351 | 12 940 | 107 827 | 0.227 |
| run2 s-aw | 41 935 | 1 979 | 20 105 | 0.106 |
| run2 o-main | 40 675 | 13 970 | 107 827 | 0.464 |
| run2 o-aw | 41 935 | 2 686 | 20 105 | 0.225 |

run1 cost 4.882 USD and run2 1.046 USD, 5.928 USD together. The running total of the 55 USD cap was 48.722 USD after run1 and 49.766 USD after run2.

## Groq overfit check (partial, not the task 5.1 and 5.3 measurement)

A separate small check that the new text does not overfit its cases, run on Groq in a scratch directory (not committed), 10 cases (`crm-total-leads`, `crm-leads-per-month`, `crm-funnel-by-stage`, `crm-top-5-deals`, `infra-top-3-cpu-hosts`, `crm-created-in-month`, `infra-three-kpis`, `crm-ambiguous`, `chat-add-first-message`, `shop-customer-order-totals`), `--repeat 3`. "Before" is the old text, "before + new cases" the old text on the cases of this change. Runs that ended in `provider_http_error` (rate limit) are excluded from the counts; the raw counts are in the last column.

| Model | Before | Before + new cases | After | Raw (with provider errors) |
| --- | --- | --- | --- | --- |
| gpt-oss-120b | invalid (29 of 30 provider errors, daily quota spent) | 23 / 26 | 25 / 28 | 1/30, 23/30, 25/30 |
| qwen3.8-27b | 24 / 24 | 25 / 25 | not run | 24/30, 25/30 |
| gpt-oss-20b | about 21 / 21 (raw output lost) | 22 / 22 | invalid (30 of 30 provider errors) | not kept, 22/30, 0/30 |

No overfit signal: the new text does not score below the old one on any model that has a valid pair. This is not an acceptance measurement; the Groq pairs of tasks 5.1 and 5.3 are still to be done on the free tier, and the "before" there cannot be had at the right commit any more.
