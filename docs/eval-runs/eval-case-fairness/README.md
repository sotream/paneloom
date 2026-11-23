# eval-case-fairness: the baseline (23 November 2026)

Full set of 118 cases, `--execute`, `--repeat 5`, `GENERATE_ATTEMPTS=1`, on main 4002806c (after #636, #637, the shop seed fix and `catalog-top-when-asked`). Prompt ids: generate@59/61/62, repair@61/62, chat@59/60, chat-repair@59, select@2. `h-*` is Haiku 5.5, `s-*` Sonnet 5.5, `o-*` Opus 5.5; `-main` is the six SQL-seeded and generated datasets, `-aw` AdventureWorks. `report.json` and `report.md` only; the raw debug files are not committed.

## Pass rates

| Model | main (520 runs) | aw (60 runs) |
| --- | --- | --- |
| Haiku 5.5 | 515 / 520 (99.0 %) | 59 / 60 (98.3 %) |
| Sonnet 5.5 | 511 / 520 (98.3 %) | 59 / 60 (98.3 %) |
| Opus 5.5 | 514 / 520 (98.9 %) | 60 / 60 (100 %) |

There is no pass-rate gate and no rerun. Every case below 5 of 5 is analysed.

## Cases below 5 of 5

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Haiku | `crm-leads-per-week` | 4/5 | `provider_timeout`: the provider failed, not the model. The harness reports it as a failed run (the spec says a provider failure makes the `status` check fail); whether to report such runs as `error` is open. |
| Haiku | `infra-direction-host-count` | 4/5 | Model miss: a KpiCard without `polarity`. |
| Haiku | `shop-customer-order-totals` | 2/5 | Prompt-contract gap: grouped by name, two customers share a name. Goes to a new change. |
| Opus | `shop-customer-order-totals` | 1/5 | The same gap. |
| Haiku | `aw-avg-list-price-by-product-line` | 4/5 | Model miss: `multiple_json` in the table selection. |
| Sonnet | `chat-person-means-owner` | 0/5 | Case bug: the case allowed only owner, name and email; Sonnet offered Owner plus Source and Stage, or Owner plus Name and Source. Fixed: `options_among` owner, name, email, source, stage. |
| Sonnet | `shop-eu-revenue-filter` | 1/5 | Missing reading: paid and shipped only (pending and cancelled left out). Added, 5667.5 on `orders.amount`, 6912.5 on `line_total`. |
| Sonnet | `aw-orders-by-status-ambiguous` | 4/5 | Model miss: the option "Work orders", which is the known wrong answer. |
| Opus | `shop-segment-category-matrix` | 3/5 | Harness bug: `result_values` judged only the first widget of the component; Opus answered with three widgets (by segment, by category, segment and category), and the first BarChart was judged. Fixed: any widget of the component may hold. |

A side note of the analysis: the assumption "orders without a customer are not listed" is false, because the joins are LEFT. This goes to the new change with the grouping gap.

## What this baseline also measures

`catalog-top-when-asked` (prompt ids generate@59/61/62, chat@59/60): `aw-chat-add-scrap-by-reason` went from 1/5 to 5/5 for Haiku and from 2/5 to 5/5 for Sonnet; Opus stayed at 5/5. No miss of this baseline comes from the top line.

## Alternatives taken

The raw files keep only the runs that failed or needed a repair, so the alternative taken by a passing run is not recorded. The runs that failed show: Haiku and Opus grouped `shop-customer-order-totals` by name; Opus answered `shop-segment-category-matrix` with three widgets, cancelled orders left out, now an alternative; Sonnet's `chat-person-means-owner` options are listed above.

## Spend

USD is computed from the report tokens at the rates Haiku 0.10 / 0.50 / 0.01, Sonnet 2 / 10 / 0.10 and Opus 4 / 20 / 0.20 USD per million input, output and cache-read tokens. It is not the provider's billing.

The first Haiku attempt on 99c697a6 cost 0.342 USD and found the seed bug (`shop.sql` status followed the region), fixed before these runs.

| Run | Input | Output | Cache read | USD |
| --- | --- | --- | --- | --- |
| h-main | 765 027 | 329 315 | 1 867 267 | 0.260 |
| h-aw | 565 287 | 50 484 | 240 615 | 0.084 |
| s-main | 750 086 | 183 234 | 1 874 637 | 3.520 |
| s-aw | 534 422 | 25 804 | 228 352 | 1.350 |
| o-main | 736 534 | 198 570 | 1 853 910 | 7.288 |
| o-aw | 504 680 | 21 910 | 214 028 | 2.500 |

The six runs cost 15.002 USD, 15.344 USD with the first Haiku attempt. The running total of the 55 USD cap is 43.84 USD.

## Rescoring

The fixes of this change (the options of `chat-person-means-owner`, the paid and shipped reading, any widget of the component) change the cases and the harness after these runs. The reports above are as they were scored. A rescoring of the stored raw answers under the fixes is not a rerun and is not a measurement of the models.
