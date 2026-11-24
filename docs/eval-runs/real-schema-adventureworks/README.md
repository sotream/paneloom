# real-schema-adventureworks eval record (tasks 6.1 and 6.2)

Accepted by the owner on 2026-11-23, with the reading below.

## Settings

- `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--execute` through `packages/evals/scripts/adventureworks.mjs`, and `--debug-raw` (the raw file is not committed). Defaults otherwise: category values and data checks are on.
- The main run is on branch commit `5bd63997`:
  - `h-smoke`: `--case aw-order-count-smoke --repeat 1` on Haiku;
  - `h-aw`, `s-aw`, `o-aw`: `--dataset adventureworks --repeat 5` on `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`.
- The rerun is on `bc27623e`, after the case fix: `rerun/h-aw`, `rerun/s-aw` and `rerun/o-aw` ran `--case aw-orders-by-status-ambiguous --repeat 5` on the same three models.

## Pass rates (passed runs of all runs)

| Run | Model | Cases passed | Runs passed |
| --- | --- | --- | --- |
| h-smoke | Haiku 5.5 | 1 / 1 | 1 / 1 |
| h-aw | Haiku 5.5 | 10 / 12 | 51 / 60 (85.0 %) |
| s-aw | Sonnet 5.5 | 10 / 12 | 53 / 60 (88.3 %) |
| o-aw | Opus 5.5 | 11 / 12 | 55 / 60 (91.7 %) |
| rerun/h-aw | Haiku 5.5 | 1 / 1 | 5 / 5 |
| rerun/s-aw | Sonnet 5.5 | 0 / 1 | 3 / 5 |
| rerun/o-aw | Opus 5.5 | 1 / 1 | 5 / 5 |

By case (main run; the ambiguous case also shows its rerun after the fix):

| Case | Haiku | Sonnet | Opus |
| --- | --- | --- | --- |
| `aw-order-count-smoke` | 5/5 | 5/5 | 5/5 |
| `aw-revenue-by-territory` | 5/5 | 5/5 | 5/5 |
| `aw-top-subcategories-units` | 5/5 | 5/5 | 5/5 |
| `aw-units-by-category-too-deep` | 5/5 | 5/5 | 5/5 |
| `aw-headcount-by-department` | 5/5 | 5/5 | 5/5 |
| `aw-avg-list-price-by-product-line` | 5/5 | 5/5 | 5/5 |
| `aw-orders-by-status-ambiguous` | 0/5, rerun 5/5 | 1/5, rerun 3/5 | 0/5, rerun 5/5 |
| `aw-unanswerable-web-traffic` | 5/5 | 5/5 | 5/5 |
| `aw-chat-add-scrap-by-reason` | 1/5 | 2/5 | 5/5 |
| `aw-top-vendors-by-spend` | 5/5 | 5/5 | 5/5 |
| `aw-online-orders-per-month-2024` | 5/5 | 5/5 | 5/5 |
| `aw-inventory-by-location` | 5/5 | 5/5 | 5/5 |

## Spend

Tokens are summed from `cases[].tokens` of each report. Rates, in USD per million input / output / cache-read tokens: Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20.

| Run | Input | Output | Cache read | USD |
| --- | --- | --- | --- | --- |
| h-smoke | 9 022 | 434 | 0 | 0.001 |
| h-aw | 556 990 | 49 917 | 294 944 | 0.084 |
| s-aw | 526 641 | 25 887 | 274 968 | 1.340 |
| o-aw | 498 985 | 21 023 | 261 552 | 2.469 |
| rerun/h-aw | 48 504 | 3 810 | 20 160 | 0.007 |
| rerun/s-aw | 45 060 | 1 539 | 20 160 | 0.108 |
| rerun/o-aw | 45 060 | 1 559 | 20 160 | 0.215 |
| **All** | | | | **about 4.22** |

The estimate in `tasks.md` 6.1 was about 3.5 USD; the stop rule was 6 USD.

## Table selection

- `selection.via` is `model` in every run of every case, with two exceptions:
  - `aw-unanswerable-web-traffic` is `clarification` on all three models;
  - `aw-orders-by-status-ambiguous` is `model`, except one Sonnet run that asked (`clarification`).
- The filter and order fallbacks never fired.
- The catalog was at most 15 127 characters, about 5 043 estimated tokens of 8192.

## What the models did

- **`aw-headcount-by-department`** (5/5 on all three models): the path, view or tables, was not recorded. `--debug-raw` keeps only the attempts of failed or repaired runs. A follow-up harness change to record it is queued.
- **`aw-units-by-category-too-deep`** (5/5 on all three models):
  - Haiku first tried the four joins (`join_limit`), then repaired to a subcategory answer with an assumption; one run asked instead.
  - Sonnet also repaired. Three runs grouped by `productcategoryid`, two by subcategory name.
  - Opus answered without a repair.

## Root causes of the cases below 5 of 5

- **`aw-orders-by-status-ambiguous`** (main run: Haiku 0/5, Sonnet 1/5, Opus 0/5): a case bug.
  - The case expected a question offering sales, purchase and work orders. `workorder` has no `status` column, and the prompt says not to ask when the schema can answer.
  - Fixed in `e5eeb0fb` and `bc27623e`: the case now accepts a question, or a dashboard on `salesorderheader.status` or `purchaseorderheader.status` whose assumption names which orders it read. The guard "Case names exist in the schema" (`packages/evals/test/schema-names.test.ts`) keeps a case from naming a table or column the schema does not have.
  - In the rerun, Sonnet's two misses counted "order header" rows without saying sales or purchase, so the check fails them correctly. A follow-up prompt rule is queued: name the table chosen when a word fits several.
- **`aw-chat-add-scrap-by-reason`** (Haiku 1/5, Sonnet 2/5): the model sets `top: 10` without being asked, so 6 of the 16 reasons fold into "Other" and `result_values` fails.
  - The catalog says what `top` does but not when to set it.
  - A separate change is queued after prompt-diet.

The eval-case fairness audit found no other false fact in the AdventureWorks cases.
