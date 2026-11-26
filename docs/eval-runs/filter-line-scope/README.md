# filter-line-scope: eval record

The measurement of `openspec/changes/filter-line-scope` (tasks 3.1 to 3.3). Variant V3 of the A/B: the filter becomes the subject of the filter-only line ("A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest ...") and the line closes with ", and every other reason to ask above still holds" (+65 characters, no bound moved). Only the `generate` kinds moved (`generate@119` to `@122`, chat ids stay). The full run was taken at `a457766c` (implementation `6ab1e113`; the reports show `generate@119`, `@121`, `@122`, `chat@116`). The "before" is the fourth full run (`c845b939`, `generate@117`), in `filter-line-build-first/full-*`. Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. A/B: static, `--repeat 10`. Full run: `--repeat 5`, `--execute`. `h-*` Haiku 5.5, `s-*` Sonnet 5.5; `-s` simple and shop tiers (93 cases), `-n` new tier (11 cases), `-aw` AdventureWorks (12 cases): 580 runs per model.

## A/B (before the change, throwaway copies of `c845b939`, `ab/`)

Haiku 5.5, 10 runs per cell; the five variants of the design (V0 the control `@117`, V1 +49, V2 +16, V3 +65 = V1 and V2, V4 -124 back to the line of `@109`):

| Case | V0 | V1 | V2 | V3 | V4 |
| --- | --- | --- | --- | --- | --- |
| `crm-won-amount-per-customer` (must ask) | 5/10 | 7/10 | 7/10 | **9/10** | 7/10 |
| `crm-filter-by-lead-name`, `hd-filter-by-ticket-number` (build) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| `crm-lead-name-filter-only`, `crm-customer-lifetime-value`, `infra-cost-per-host` (ask) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| USD | 0.029 | 0.017 | 0.017 | 0.017 | 0.017 |

V0 also had `erp-chat-add-work-orders` 10/10. Every miss was the same DataTable of won leads as "customers". Sonnet 5.5 on V3: `crm-won-amount-per-customer`, `crm-filter-by-lead-name`, `crm-lead-name-filter-only` and `hd-filter-by-ticket-number` 40/40, every first attempt valid, 0.116 USD. A/B and Sonnet check 0.214 USD; running total 100.009 USD. The case is noisy (`@117` is 5/15 in all, V3 against V0 9/10 against 5/10, Fisher one-sided p about 0.07), so the full run is a second sample. Only V3 met the bar set before the A/B (target at least 8/10, every guard 10/10).

## Full run (task 3.1)

| Model | simple (465) | new (55) | AdventureWorks (60) | Total | run 4 (`c845b939`) | USD |
| --- | --- | --- | --- | --- | --- | --- |
| Haiku | 465 | 55 | 60 | 580 / 580 (100 %) | 574 | 0.340 |
| Sonnet | 465 | 55 | 59 | 579 / 580 (99.8 %) | 575 | 4.831 |

Total 5.171 USD (estimate 5.2); running total 100.009 to 105.18 USD (cap 115, stop at 112).

`multiple_json` parse errors, counted from `debug-raw.jsonl`: 0 in every run (run 4 had one, run 3 two).

## Failed runs and root causes (task 3.2)

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Sonnet | `aw-orders-by-status-ambiguous` | 4/5 (run 4: 0/5, run 3: 0/5) | One run built the dashboard with an assumption where a clarification was expected (`status ok`, `assumptions_include`, `uses_column`). No root cause found; the case moved from 0/5 to 4/5 without a text change aimed at it, so it is not traced to this change. It stays open. |

Acceptance (design "Measurement"): `crm-won-amount-per-customer` on Haiku at least 4/5 and on Sonnet 5/5: met (5/5 on both, in a run where run 4 gave 0/5). Every `filters` case and every case that expects a question at least as in run 4: met (the only miss is the one above, better than run 4). Haiku `erp-chat-add-work-orders` is 5/5 again, which supports the noise reading of run 4.

## What it led to

V3 is on `main` and the full run is clean apart from one Sonnet run. The prompt line for the filter-only request is now `filter-line-build-first` plus `filter-line-scope`. `aw-orders-by-status-ambiguous` on Sonnet remains the open item (0/5, 0/5, 4/5 in the last three runs, no root cause).

## Runs

| Folder | Content |
| --- | --- |
| `ab/V{0..4}-haiku`, `ab/V3-sonnet` | the A/B |
| `full-{h,s}-{s,n,aw}` | the full run at `a457766c` |
