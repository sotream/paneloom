# snapshot-measures: eval record

Full run of `snapshot-measures` (#1105), measured at `f52b2bcc` (`generate@195` to `@202`, `chat@197` to `@204`; seen in the reports: `generate@201`/`@202`, `repair@201`/`@202`, `chat@203`/`@204`, `select@3`). The "before" is `value-rules-in-prompt/full-*`. Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`, `--repeat 5`, `--execute`. `h-*` Haiku 5.5, `s-*` Sonnet 5.5. `-s` is the simple and shop tiers (101 cases), `-n` the new `saas-daily` tier (12 cases; the `-n` tier of the before record was another set, so it is not compared), `-aw` AdventureWorks (12 cases). Execute database: a throwaway PostgreSQL 16 container.

## Full run

| Model | simple (505) | saas-daily (60) | AdventureWorks (60) |
| --- | --- | --- | --- |
| Haiku | 499 | 54 in the report, 60 rescored | 60 |
| Sonnet | 501 | 60 | 58 |

No errored run.

Scoring correction: after the run, the owner approved a change to `snapshot_choice_line` (`7b668395`). The check now passes when the assumptions of one widget name the last day and what the measure was summed over, in one line or two. All six failed Haiku `saas-daily` runs had the right `sum_last` measure and numbers, and put the two halves in two assumptions ("Paying accounts is the value on the latest day with data." / "The value is summed across all regions, plans and channels on that day."). Rescored from `debug-raw.jsonl` with the new check, all six pass, so Haiku `saas-daily` is 60/60. The committed `full-h-n/report.json` keeps the original scoring.

## Failed runs and root causes

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Haiku | `hd-tickets-by-channel` | 3/5 | Known model miss: `count` instead of `count_distinct` on the repeated `ticket_no`; seen in earlier records. |
| Haiku | `crm-won-amount-per-customer` | 3/5 | Known model miss: reads "customer" as a won lead and builds a table instead of asking. |
| Haiku | `rules-no-assumption` | 3/5 | Known check strictness (follow-up #1051): an assumption about spelling or "as stored" with no column. Main 7/10 against this branch 8/10 in a ×10 A/B. |
| Sonnet | `crm-filter-by-source` | 4/5 | `count_distinct` on `id` ("counts each lead once by its id"). This drift is what the wording iterations below fought; B3a held 10/10 in the ×10 screen. |
| Sonnet | `rules-no-assumption` | 2/5 | Known (#1051): "Priority values are shown as stored" without a `spellings` entry. |
| Sonnet | `aw-headcount-by-department` | 3/5 | Table selection (`select@3`, unchanged and without the snapshot line): the answer had prose after the JSON, so it fell back to the word filter, which misses `vemployeedepartment`. Not caused by this change. |

## How the wording got here

| Wording | Sonnet CRM count cases (×10 each, 3 cases) | Haiku AdventureWorks |
| --- | --- | --- |
| main | 30/30 | — |
| first wording (forbade `sum` for levels) | 25/30 | — |
| A / B / C | 29 / 30 / 24 of 30 | B: `sum_last` on `productinventory` by `modifieddate` (inventory case 3/5) |
| B1 / B2 (added a current-values sentence) | 25 / 28 of 30 | 120/120 both |
| B3a (merged) / B3b | 30 / 29 of 30 | 119/120 (a `select@3` fallback, not the rule) / 120/120 |

Root cause of the Sonnet drift: the failing runs share one assumption, "counts each lead once by its id". Wordings that talk about rows ("one row per day for each mix", "no daily rows") lean on the existing duplicates rule and pull Sonnet towards deduplication. B3a keeps B and adds one sentence without row words: a date that only says when a record last changed is not a day column, and the numbers of such a table stay `sum`.

Billed spend for #1105, all runs: about 29.5 USD, estimated from tokens.
