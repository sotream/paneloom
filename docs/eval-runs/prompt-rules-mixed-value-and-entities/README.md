# prompt-rules-mixed-value-and-entities eval record (tasks 5.1 to 5.3)

Accepted by the owner on 2026-11-22.

## Settings

- `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw` (not committed), defaults otherwise (category values and data checks on). Branch head `565c5122` (generate@21/@22, chat@19/@20, select@2).
- `after/` is the full simple-tier Haiku run, `before/` the latest full Haiku record on main (`../table-selection/rerun/h-simple`, main `24f4e542`). `compare-haiku.md` is `paneloom-eval compare before after --min-repeat 5 --require-gain`: no blocking drop.
- `h-new`: Haiku, 11 new-tier cases, execute. `s-t` and `o-t`: Sonnet and Opus, 29 static cases; `s-e` and `o-e`: the 5 `erp` and `enterprise` cases in execute mode.

## Pass rates

| Run | Model | Mode | Cases | Runs passed |
| --- | --- | --- | --- | --- |
| after (h-simple) | Haiku 5.5 | static | 92 / 92 | 460 / 460 |
| h-new | Haiku 5.5 | execute | 11 / 11 | 55 / 55 |
| s-t | Sonnet 5.5 | static | 29 / 29 | 145 / 145 |
| s-e | Sonnet 5.5 | execute | 5 / 5 | 25 / 25 |
| o-t | Opus 5.5 | static | 29 / 29 | 145 / 145 |
| o-e | Opus 5.5 | execute | 5 / 5 | 25 / 25 |

So Haiku 460/460 + 55/55, Sonnet 145/145 + 25/25, Opus 145/145 + 25/25.

## Spend

Token sums from `cases[].tokens`; rates in USD per million input / output / cache-read tokens: Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20.

| Run | Input | Output | Cache read | USD |
| --- | --- | --- | --- | --- |
| h-simple (after) | 324 333 | 280 209 | 2 096 069 | 0.193 |
| h-new | 433 986 | 35 927 | 217 185 | 0.064 |
| s-t | 167 177 | 59 456 | 681 768 | 0.997 |
| s-e | 239 505 | 10 271 | 101 269 | 0.592 |
| o-t | 160 795 | 63 201 | 672 662 | 2.042 |
| o-e | 239 136 | 11 217 | 100 720 | 1.201 |
| **This run** | | | | **5.089** |

Running total of the shared 30 USD cap: **11.316 USD** (6.227 for the `table-selection` rerun plus 5.089 here).

History: the first plan's targeted run on the old branch, before the amendment (12 cases, Haiku, Sonnet, Opus; generate@13, repair@13, chat@11), cost 1.016 USD (Haiku 0.025, Sonnet 0.287, Opus 0.704). Its reports are not committed. It left `infra-top-3-cpu-hosts` at 1/5 on Haiku and everything else at 5/5 on the three models; the amendment and this run supersede it. It is not in the 11.316 total.

## Readings for task 5.2 (a line is met at 4 of 5; every case below reached 5 of 5 on every model)

| Case | Haiku | Sonnet | Opus |
| --- | --- | --- | --- |
| `infra-average-value-per-host` | 5/5 | 5/5 | 5/5 |
| `chat-average-value-asks` | 5/5 | 5/5 | 5/5 |
| `crm-customer-lifetime-value` | 5/5 | 5/5 | 5/5 |
| `crm-won-amount-per-customer` | 5/5 | 5/5 | 5/5 |
| `crm-lead-name-filter-only` | 5/5 | 5/5 | 5/5 |
| `crm-direction-source-table` | 5/5 | 5/5 | 5/5 |
| `crm-recent-leads` | 5/5 | 5/5 | 5/5 |
| `ent-shipments-by-carrier` | 5/5 | 5/5 | 5/5 |
| `ent-web-orders-per-month` | 5/5 | 5/5 | 5/5 |
| `ent-chat-add-tickets-by-priority` | 5/5 | 5/5 | 5/5 |
| `ent-overtime-by-department` | 5/5 | 5/5 | 5/5 |
| `infra-top-3-cpu-hosts` | 5/5 | 5/5 | 5/5 |

- Average value per host and its chat variant: 0 of 5 before, 5 of 5 on all three models. `crm-customer-lifetime-value`: 0 of 5 on Opus before, now 5 of 5 on Opus and no drop on Haiku (was 4/5) or Sonnet. `crm-won-amount-per-customer`: new case, 5 of 5.
- The three amendment targets on `crm` pass 5 of 5 on Haiku as well, not only "no drop".
- Guards: every guard is at least 4 of 5 on each model (all 5 of 5). `ent-overtime-by-department` passes 5 of 5 on all three models, so its check on `rpt_employee_headcount` never failed. `infra-top-3-cpu-hosts` on Haiku is 5/5 here; it was 2/5 in the first table-selection run and 1/5 in the old targeted run, and 5/5 in the table-selection rerun, so the earlier misses were not stable; no cause is claimed from the reports.
- `shop`: all 16 cases 5 of 5 on Haiku, Sonnet and Opus.
- `compare` of the full Haiku run against the before side accepts it (`compare-haiku.md`).
- Views reading (the runs that built on a curated view for `ent-shipments-by-carrier`, `ent-web-orders-per-month`, `ent-chat-add-tickets-by-priority`): **not available**. `--debug-raw` only holds failed or repaired attempts, and `h-new`, `s-e` and `o-e` have 0 such records (all 15 runs per model passed at the first attempt); `report.json` records no table list of the generated widgets. All three cases passed 5 of 5 on every model, and their checks accept both paths, so this is not a gate.
- No miss exists, so there is nothing to read from `--debug-raw`. The debug-raw files of `h-simple` (10 records), `s-t` (6) and `o-t` (2) hold attempts that were repaired or invalid and then passed in the same run (all runs passed).

## Follow-up note (CI eval-gate)

The `--current` step of the `eval-gate` job cannot pass for a run split into a static simple tier and an execute new tier: the after report must hold every case id of the checkout, and `erp-fallback-filter` and `ent-fallback-timeout` are offline-only and skipped in execute mode. This record passes the ticked-line, added-record and `compare` (without `--current`) checks. Follow-up, no code change here.
