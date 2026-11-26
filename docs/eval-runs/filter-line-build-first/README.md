# filter-line-build-first: eval record

The measurement of `openspec/changes/filter-line-build-first` (tasks 3.1 to 3.4). Variant C of the A/B: F1 puts the build case first in the filter-only line of the generate kinds ("is built with no question", "leaving that Filter out needs no choice from the user", a library example), F3 rewords the assumptions item to "a Filter left out by the Filter rule below". All eight tables moved (`generate@111` to `@118`, chat `@109` to `@116`); the `generate` size bound moved to 82 %. The full run was taken at `c845b939` (implementation `9ab65a36`; the reports show `generate@115`, `@117`, `@118`, `chat@116`). The "before" is the third full run (`548d21cf`, `generate@109`), in `full-run2-prompt-fixes/full-*`. Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. A/B and confirmation: static, Sonnet 5.5. Full run: `--repeat 5`, `--execute`, `h-*` Haiku 5.5, `s-*` Sonnet 5.5; `-s` is the simple and shop tiers (93 cases), `-n` the new tier (11 cases), `-aw` AdventureWorks (12 cases): 580 runs per model.

## A/B (before the change, throwaway copies of `548d21cf`, `ab/`)

Sonnet 5.5, `--repeat 10`, 30 runs per variant:

| Variant | `crm-filter-by-lead-name` | `crm-lead-name-filter-only` | `hd-filter-by-ticket-number` | `multiple_json` | USD |
| --- | --- | --- | --- | --- | --- |
| `@109` (run 3, targeted) | 0/10 | 10/10 | 10/10 | 0 | 0.080 |
| A: F3 | 1/10 (9 questions) | 10/10 | 10/10 | 0 | 0.085 |
| B: F1 | 10/10 (1 first attempt invalid, then passed) | 10/10 | 10/10 | 0 | 0.110 |
| **C: F1 + F3** | **10/10, every first attempt valid** | 10/10 | 10/10 | 0 | 0.098 |
| D: F1 + F2 + F3 | 9/10 (1 question) | 10/10 | 10/10 | 0 | 0.096 |

(The `@109` row is the targeted run of `full-run2-prompt-fixes/targeted-s-filters`.) Confirmation of C (`ab/C-confirmation`): static, `--repeat 5`, the 12 `filters` cases and the 18 cases that expect a clarification (29 cases, `crm-lead-name-filter-only` in both sets): 145 / 145, no `multiple_json`, 0.652 USD. A/B and confirmation 1.041 USD; running total 94.598 USD. Haiku was not in the A/B.

## Targeted step 1 (task 3.1)

Not run as a separate set after the merge: the A/B and the confirmation above, taken before, are the targeted measurement, and the full run below repeats the three cases (Sonnet `crm-filter-by-lead-name` 5/5, `crm-lead-name-filter-only` 5/5, `hd-filter-by-ticket-number` 5/5).

## Full run (task 3.2)

| Model | simple (465) | new (55) | AdventureWorks (60) | Total | run 3 (`548d21cf`) | USD |
| --- | --- | --- | --- | --- | --- | --- |
| Haiku | 460 | 54 | 60 | 574 / 580 (99.0 %) | 579 | 0.342 |
| Sonnet | 465 | 55 | 55 | 575 / 580 (99.1 %) | 569 | 4.855 |

Full run 5.197 USD; with the A/B and confirmation 6.238 USD; running total 94.598 to 99.795 USD (cap 105). The Sonnet run was started after a pause at the Haiku/Sonnet boundary, because the Haiku-proxy estimate (6.6 USD) was too pessimistic; the estimate from run 3 (4.88 USD) was used.

`multiple_json` parse errors, counted from `debug-raw.jsonl`: run 3 two (Sonnet, `crm-filter-by-source`, `hd-direction-open-tickets`); here one (Sonnet, `chat-add-to-existing`), repaired; the case this change is for has none, in the A/B, the confirmation or the full run. Haiku 0 in both runs.

## Failed runs and root causes

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Haiku | `crm-won-amount-per-customer` | **0/5** (run 3: 4/5) | The case expects a clarification (customers are not recorded; the schema has only `leads`). Every answer built won leads per id and name, with the name as "Customer", and said so in an assumption. Between runs 3 and 4 the generate text differs in two lines only (F3, F1). The next change traces it to the filter-only line, whose build verdict read as a verdict for every measure request. Fixed by `filter-line-scope`. |
| Haiku | `erp-chat-add-work-orders` | 4/5 | One run asked "Per week by which work order date?". Its chat prompt changed only in F3 and the question has nothing to do with a Filter; it was 10/10 in the control of the next A/B. Noise, no change. |
| Sonnet | `aw-orders-by-status-ambiguous` | **0/5** (run 3: 0/5) | Builds the dashboard with an assumption where a clarification was expected (`status ok`, `assumptions_include`, `uses_column`). Not caused by this change: it was 0/5 before it. No root cause found; it moves in the next record (4/5) and stays open. |

Acceptance (design "Measurement"): step 1 matches the A/B (met); "every case that expects a question still asks" is not met on `crm-won-amount-per-customer` (Haiku) and `aw-orders-by-status-ambiguous` (Sonnet); Sonnet's `crm-filter-by-lead-name` and every `filters` case pass 5/5.

## What it led to

C fixed Sonnet's `crm-filter-by-lead-name` (0/5 to 5/5) and the Sonnet simple tier is 465/465. It cost Haiku `crm-won-amount-per-customer`, which led to the A/B of `filter-line-scope`.

## Runs

| Folder | Content |
| --- | --- |
| `ab/{A,B,C,D}` | the four variants, Sonnet, `--repeat 10`, 3 cases |
| `ab/C-confirmation` | variant C, 29 cases, `--repeat 5` |
| `full-{h,s}-{s,n,aw}` | the full run at `c845b939` |
