# join-depth-and-names: eval record

The measurement of `openspec/changes/join-depth-and-names` (tasks 4.2, 4.4, 4.4a and 4.5), run by the orchestrator on Anthropic only: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`, the `aw-*` cases through `scripts/adventureworks.mjs`. `h-*` is Haiku 5.5, `s-*` Sonnet 5.5, `o-*` Opus 5.5; `-main` is the SQL-seeded datasets (16 cases), `-aw` AdventureWorks (8 cases). Only `report.json` and `report.md` are committed (`run1/<model>-<set>`, `run2/<model>-<set>`); `debug-raw.jsonl` and keys are not.

**The Groq "before" and "after" (tasks 4.1 and 4.3) are pending.** The "before" taken on 23 November on `openai/gpt-oss-120b` is invalid: 31 of 32 runs ended in `provider_http_error` because the daily quota was spent, so it measures nothing. A rerun waits for the free tier. The change was archived on 26 November (#725) with tasks 4.1 and 4.3 still open; the Groq part stays pending.

## Runs

| Run | Commit | Prompt ids (in the reports) | Cases |
| --- | --- | --- | --- |
| run1 | main `4f60e2f8` | `generate@79 to @82`, `chat@77 to @80` (`generate@82`, `chat@80`, `select@3`) | the 24 cases of design 7, all three models |
| run2 | `47d7cd5e`, after the owner-approved amendment (#657, #658): the JOIN column line says "Any column of a joined table, its id too, carries "table"" | `generate@83 to @86`, `chat@81 to @84` (`generate@86`, `chat@84`) | Haiku all 24 cases; Sonnet and Opus 8 cases: `shop-top-customers-table`, `shop-customer-order-totals`, `shop-headcount-per-manager`, `shop-eu-revenue-filter`, `shop-segment-category-matrix`, `aw-top-vendors-by-spend`, `aw-headcount-by-department`, `erp-spend-by-supplier-country` |

| Model | run1 | run2 |
| --- | --- | --- |
| Haiku | 119 / 120 (99.2 %): main 79/80, aw 40/40 | 120 / 120 (100 %) |
| Sonnet | 120 / 120 | 40 / 40 (8 cases) |
| Opus | 120 / 120 | 40 / 40 (8 cases) |

`shop-eu-revenue-filter` and `erp-spend-by-supplier-country` are in the Sonnet and Opus run2 only; they are not among the 24 cases of run1 or of Haiku run2.

The first Haiku and Sonnet `-aw` runs were killed by another agent's cleanup (exit 143) and rerun at the same commit; the rerun is `run1/h-aw` and `run1/s-aw`. The killed partial outputs are not committed, and their cost, about 0.6 USD, is lost.

## Acceptance (task 4.4)

1. `aw-units-by-category-too-deep` is 5/5 on all three models, one attempt in every run, no `join_limit` attempt. Before, Haiku and Sonnet took a median of 2 attempts.
2. `shop-headcount-per-manager` is 5/5 on all three models in run1 and again in run2.
3. `aw-avg-list-price-by-product-line` is 5/5 on Haiku; no `multiple_json` selection answer in any run.
4. Against the baseline `eval-case-fairness`: the only drop below 5/5 is Haiku `shop-top-customers-table` in run1 (below). Run2 has none.
5. Groq: pending, see above.
6. Every failed run has a root cause (below).

## Cases below 5 of 5

| Model | Case | run1 | run2 | Root cause |
| --- | --- | --- | --- | --- |
| Haiku | `shop-top-customers-table` | 4/5 | 5/5 | Run 3 wrote the dimension `{"field":"id","alias":"customer_id"}` without `"table"` on the base table `orders` joined to `customers`, so it grouped by `orders.id`, not `customers.id` (`any_of` failed). A gap that already existed, not caused by the new text: `TABLE_RULES` gives a `member_id` example with a bare `id`, and the JOIN column line only said that a column of a joined table carries `"table"` for the columns that are not an id. Runs 0, 2 and 4 wrote `customers.id`, run 1 a bare `customer_id`. Sonnet and Opus wrote `customers.id` 5/5 in run1. It was not seen in any earlier record. The amendment says "Any column of a joined table, its id too, carries `"table"`"; run2 is 5/5 on all three models, with `customers.id`. |

Every other case of run1 (24 cases) and run2 is 5/5 on every model that ran it. There are no `join_limit` and no `multiple_json` issue codes in any run; the only issue code of run1 is the one `any_of` failure above, and run2 has none.

## Spend

USD is computed from the report tokens at Haiku 0.10 / 0.50 / 0.01, Sonnet 2 / 10 / 0.10, Opus 4 / 20 / 0.20 USD per million input, output and cache-read tokens. It is not the provider's billing.

| Run | Input | Output | Cache read | USD |
| --- | --- | --- | --- | --- |
| run1 h-main | 289 484 | 60 217 | 269 731 | 0.062 |
| run1 h-aw | 347 175 | 31 050 | 140 700 | 0.052 |
| run1 s-main | 284 788 | 37 802 | 263 977 | 0.974 |
| run1 s-aw | 331 880 | 15 337 | 135 905 | 0.831 |
| run1 o-main | 282 410 | 38 718 | 263 977 | 1.957 |
| run1 o-aw | 319 630 | 16 195 | 135 905 | 1.630 |
| run2 h-main | 294 004 | 62 805 | 270 562 | 0.064 |
| run2 h-aw | 351 590 | 30 953 | 140 630 | 0.052 |
| run2 s-main | 77 485 | 20 226 | 116 522 | 0.369 |
| run2 s-aw | 75 130 | 3 646 | 32 334 | 0.190 |
| run2 o-main | 77 485 | 19 712 | 116 522 | 0.727 |
| run2 o-aw | 75 130 | 4 224 | 32 334 | 0.391 |

run1 cost 5.505 USD (plus about 0.6 USD lost with the killed runs) and run2 1.793 USD: 7.298 USD in the reports, about 7.9 USD with the lost runs.

## Eval-case-fairness task 5.2

`eval-case-fairness` task 5.2 (the measurement of the join cases) is done here. The archived change keeps its text; this record is where it was met.
