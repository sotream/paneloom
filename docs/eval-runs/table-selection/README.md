# table-selection eval record (tasks 9.1 to 9.3)

Accepted by the owner on 2026-11-22, with the reading below.

## Settings

- `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw` (the raw file is not committed). Defaults otherwise (category values and data checks on).
- Simple tiers run in static mode, the new tiers (`erp`, `enterprise`) with `--execute`.
- `first/`: main `51bf7f97`, before the case fixes. Haiku only: `h-simple` (89 cases), `h-new` (13 cases).
- `rerun/`: main `24f4e542`, after the case, seed and harness fixes of #607 and #608. `h-simple` (90 cases), `h-new` (11 cases; `erp-fallback-filter` and `ent-fallback-timeout` are offline-only and skipped in execute mode), `s-guard` and `o-guard` (25-case simple guard subset on Sonnet and Opus), `s-new` and `o-new` (11 new-tier cases).

## Pass rates (passed runs of all runs)

| Run | Model | Mode | Cases passed | Runs passed |
| --- | --- | --- | --- | --- |
| first/h-simple | Haiku 5.5 | static | 80 / 89 | 425 / 445 |
| first/h-new | Haiku 5.5 | static | 8 / 13 | 44 / 65 |
| rerun/h-simple | Haiku 5.5 | static | 88 / 90 | 444 / 450 |
| rerun/h-new | Haiku 5.5 | execute | 11 / 11 | 55 / 55 |
| rerun/s-guard | Sonnet 5.5 | static | 25 / 25 | 125 / 125 |
| rerun/s-new | Sonnet 5.5 | execute | 7 / 11 | 39 / 55 |
| rerun/o-guard | Opus 5.5 | static | 24 / 25 | 120 / 125 |
| rerun/o-new | Opus 5.5 | execute | 9 / 11 | 45 / 55 |

Cases below 5 of 5 in the rerun: `infra-average-value-per-host` 0/5 and `crm-period-ambiguous-month` 4/5 (Haiku simple); `ent-web-orders-per-month` 0/5, `ent-shipments-by-carrier` 4/5, `ent-overtime-by-department` 0/5, `ent-chat-add-tickets-by-priority` 0/5 (Sonnet new); `crm-customer-lifetime-value` 0/5 (Opus guard); `ent-overtime-by-department` 0/5 and `ent-chat-add-tickets-by-priority` 0/5 (Opus new).

## Spend

Tokens are summed from `cases[].tokens` of each report. Rates, USD per million input / output / cache-read tokens: Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20.

| Run | Input | Output | Cache read | USD |
| --- | --- | --- | --- | --- |
| first/h-simple | 374 885 | 308 299 | 1 903 437 | 0.211 |
| first/h-new | 525 641 | 46 748 | 240 778 | 0.078 |
| rerun/h-simple | 325 257 | 282 361 | 1 726 164 | 0.191 |
| rerun/h-new | 440 754 | 35 601 | 183 903 | 0.064 |
| rerun/s-guard | 188 549 | 45 677 | 552 901 | 0.889 |
| rerun/s-new | 431 412 | 17 656 | 173 311 | 1.057 |
| rerun/o-guard | 179 284 | 54 303 | 535 416 | 1.910 |
| rerun/o-new | 423 661 | 19 367 | 170 116 | 2.116 |
| **First run** | | | | **0.289** |
| **Rerun** | | | | **6.227** |

The lead's running total of the shared 30 USD cap (11.316 USD, with `prompt-rules-mixed-value-and-entities`) adds the rerun and that change's run (5.089 USD). The first run's 0.289 USD is not in it.

## Readings

- The first run's misses were case, seed and harness bugs, not selection faults. They were fixed in #607 and #608. One miss was a bug in selection answers with prose (the model answered with text around the table list), fixed in #611.
- The rerun's misses are explained by the root-cause analyses:
  - selection answers with prose fell back to the filter on Sonnet and Opus (fixed in #611);
  - step 2 had no rule for what a view is (fixed in #612);
  - prompt gaps for the lifetime-value and mixed-metric cases (fixed in #612).
- #612 re-measured every one of these cases; see `docs/eval-runs/prompt-rules-mixed-value-and-entities/`.
