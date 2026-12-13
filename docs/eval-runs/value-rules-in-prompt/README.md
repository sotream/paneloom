# value-rules-in-prompt: eval record

The final full run of `value-rules-in-prompt` (#1017, #1046), measured at `1efdd864` (`generate@163` to `@170`, `chat@165` to `@172`). The prompt ids seen in the reports: `generate@169`/`@170`, `repair@169`/`@170`, `chat@171`/`@172`, `chat-repair@171`, `select@3`. The "before" is `widget-rows-name-once/full-*` (`87756e8e`). Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings as in `widget-rows-name-once`: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`, `--repeat 5`, `--execute`. `h-*` Haiku 5.5, `s-*` Sonnet 5.5. `-s` is the simple and shop tiers (101 cases, 8 of them the new `rules-*` cases), `-n` the new tier (11 cases), `-aw` AdventureWorks (12 cases): 620 runs per model. Execute database: a throwaway PostgreSQL 16 container.

## Full run

| Model | simple (505) | new (55) | AdventureWorks (60) | Total | USD |
| --- | --- | --- | --- | --- | --- |
| Haiku | 503 | 55 | 60 | 618 / 620 (99.7 %) | 0.37 |
| Sonnet | 500 | 55 | 59 | 614 / 620 (99.0 %) | 5.18 |

No errored run. `paneloom-eval compare` before to after accepts all six tiers: Haiku `hd-tickets-by-channel` and Sonnet `hd-sla-by-priority-unit` 5/5 to 4/5 (tolerated, one run); Sonnet `aw-orders-by-status-ambiguous` 2/5 to 4/5 (a gain). The eight `rules-*` cases are new (not counted as a drop): Haiku 40/40, Sonnet 36/40.

Scoring correction: the committed `report.json` files were scored before `no_spelling_assumption` and `spelling_assumption_has_column` counted "as stored" as a spelling word, as the eval-harness spec says ("counted apart, merged, cleaned or taken as stored"). Rescored from `debug-raw.jsonl` with the corrected check, Haiku is unchanged and Sonnet `rules-no-assumption` drops from 4/5 to 1/5 (runs 0, 2 and 4 newly fail), so the Sonnet simple tier is 500/505, not the 503 in `full-s-s/report.json`. The other numbers in the reports stand.

## Failed runs and root causes

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Haiku | `hd-tickets-by-channel` | 4/5 | Model miss: `count` instead of `count_distinct` on the repeated `ticket_no` (signal rule). 19/20 in a ×20 A/B on both `2717162c` and `29d58d1d`, so not caused by the merged lines. |
| Haiku | `crm-won-amount-per-customer` | 4/5 | Model miss, as in earlier records: reads "customer" as a won lead and builds a table instead of asking. Old prompt (main) 6/10, this branch 8/10 in a ×10 A/B. |
| Sonnet | `hd-sla-by-priority-unit` | 4/5 | Model asked which unit to show the SLA in (hours or minutes); the case expects a dashboard. No merged column in the case. |
| Sonnet | `rules-no-assumption` | 1/5 | Wrote an assumption about how the unmerged `priority` is taken ("Priority values are shown as stored", "one combination of status and priority, as stored") without a `spellings` entry, in 4 of 5 runs. The assumption is shown to the reader, only not tied to its column; today nothing hides an assumption of a column without a rule, so the reader sees no difference. An earlier wording that listed "as stored" made Sonnet tag most of these lines. Follow-up #1051: a prompt change needs its own full run. |
| Sonnet | `aw-orders-by-status-ambiguous` | 4/5 | Known case fault (the choice of table is not named in an assumptions line); 2/5 before. |

## How the wording got here

1. `1f23dd72` (lines in the middle of the widget rules): Haiku polarity omissions on the direction cases (A/B ×10 on 5 cases: old 50/50, new 40/50).
2. `3af23650` (lines after every widget rule): direction cases 50/50, but Sonnet `crm-leads-per-month` 1/5 (`count_distinct` on a unique id), because the signal rules were no longer last.
3. `2717162c` (lines before the signal rules, "a key of the widget"): full run accepted on all tiers; Haiku wrote an assumption restating the merge in about 10 % of `rules-*` runs (×20 A/B: 150/160).
4. `29d58d1d` ("not even that they are merged or counted as one"): Haiku `rules-*` 156/160, but Sonnet `crm-leads-per-month` 20/20 to 5/20 in a ×20 A/B; the words "counted as one" moved it to `count_distinct`. Full run not accepted.
5. `1efdd864` (the same sentence without counting words, example "all spellings of Fern are one value"): ×20 A/B Sonnet `crm-leads-per-month` 20/20, Haiku `rules-*` 160/160; this full run.

Billed cost of all measurements for this change: about 29 USD (five full runs, one of them partly lost to a network outage and rerun, and the A/B runs).

## Runs

| Folder | Content |
| --- | --- |
| `full-{h,s}-{s,n,aw}` | the six reports |
