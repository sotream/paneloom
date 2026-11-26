# full-run-prompt-fixes: eval record

The measurement of `openspec/changes/full-run-prompt-fixes` (tasks 3.1, 3.3 and 3.4). The source is the full Haiku, Sonnet and Opus run of 25 November on `main` `d80d42f4` (`before-d80d42f4/`), which found the regressions. The change adds ", only in case (3)" and "with no question" to the filter-only line (generate kinds), makes the chat read a wrapped question (`outcome: "clarification"`), and moves only the question-allowed tables. The targeted sets and the second full run were taken at `a63cdccc` (implementation `ec98ae77`, `full-run-check-fixes` `0391d511` already on `main`; prompt ids `generate@99` to `@102`, `chat@99`/`@100`). Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Settings: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute` for the full runs (the targeted sets are static), `--debug-raw`. `h-*` is Haiku 5.5, `s-*` Sonnet 5.5, `o-*` Opus 5.5. In the full runs `-s` is the simple and shop tiers (93 cases), `-n` the new tier (`erp`, `enterprise`, 11 cases), `-aw` AdventureWorks (12 cases): 116 cases, 580 runs per model.

**Groq (task 3.2) was not run; a free Groq run is queued.** Task 3.2 stays open.

## Full run at `d80d42f4` (before, the source of the RCA)

| Model | simple (465) | new (55) | AdventureWorks (60) | Total | USD |
| --- | --- | --- | --- | --- | --- |
| Haiku | 460 | 55 | 60 | 575 / 580 (99.1 %) | 0.350 |
| Sonnet | 454 | 54 | 60 | 568 / 580 (97.9 %) | 5.419 |
| Opus | 462 | 55 | 58 | 575 / 580 (99.1 %) | 10.287 |

Total 16.056 USD, running total 64.428 to 80.484.

## Targeted sets (task 3.1), after the change

| Model | Case | Result |
| --- | --- | --- |
| Sonnet, `--repeat 5` | `crm-filter-by-lead-name` | 4 / 5 |
| | `hd-filter-by-ticket-number` | 5 / 5 |
| | `crm-lead-name-filter-only` (guard: must ask) | 5 / 5 |
| Haiku, `--repeat 5` | `chat-clarify-vague` | 4 / 5 |
| | `chat-person-means-owner`, `chat-average-value-asks` | 5 / 5 each |
| | guards `chat-refuse-capability`, `chat-refuse-scoped-add`, `chat-missing-column-no-candidate` | 5 / 5 each (stay words) |

Sonnet 14 / 15, Haiku 29 / 30; 0.062 and 0.006 USD. Acceptance asked for 5/5 on all nine: two runs short, see the root causes. The guard `crm-lead-name-filter-only` still asks 5/5, so "with no question" did not reach the filter-only request.

## Full run after the change (`a63cdccc`)

| Model | simple (465) | new (55) | AdventureWorks (60) | Total | USD |
| --- | --- | --- | --- | --- | --- |
| Haiku | 460 | 55 | 60 | 575 / 580 (99.1 %) | 0.341 |
| Sonnet | 461 | 55 | 57 | 573 / 580 (98.8 %) | 5.645 |

Together with the targeted sets 6.054 USD; running total 80.484 to 86.538 (cap 95). Opus was not rerun.

## Counted from `debug-raw.jsonl`

| Count | Run 1 (`d80d42f4`) | After (`a63cdccc`) |
| --- | --- | --- |
| Chat clarifications by Haiku in the wrapped form (`outcome` + `clarification`) / all chat clarifications | 5 / 14 | 2 / 13 in the full run, 2 / 11 in the targeted set |
| the same, Sonnet | 0 / 20 | 0 / 20 |
| the same, Opus | 0 / 16 | not run |
| Repairs (attempt 2), Haiku, full run | 15 | 8 |
| Repairs, Sonnet, full run | 80 | 102 (104 with the targeted sets) |
| `multiple_json` parse errors (attempts) | 0 | Sonnet 3 + 2 (all `crm-filter-by-lead-name`), Haiku 2 (targeted `chat-clarify-vague`) |
| Sonnet first attempts with `assumptions` inside `props` (generate answers) | 73 | 95 of 393 |

The wrapped answers are now read as questions, so they pass; the count shows that only Haiku writes them. The rise of Sonnet's `assumptions`-in-`props` is not caused by this change and became `full-run2-prompt-fixes`. (The design of that change cites 103 of 473 for the same run, counted with another base; the count here is by generate answers that parse as a dashboard.)

## Failed runs and root causes

Run 1 (`d80d42f4`):

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Sonnet | `crm-filter-by-lead-name` | 0/5 | Asked a question where it should build (filter on a column over 50 values plus a measure). Three lines of the text changed since its last measurement at `generate@62`: the identifier line, "use count", the readable-names line. The fix of this change states the build case in the filter-only line. |
| Sonnet | `hd-filter-by-ticket-number` | 1/5 | Built the dashboard but wrote no assumption for the Filter it left out (`assumptions_include`). Same cause. |
| Sonnet | `shop-headcount-per-manager` | 3/5 | Two runs `alias_shadows_column` after a first attempt with `assumptions` in `props`: an alias equal to another column. Addressed by `full-run-check-fixes` (self-join exemption, a clearer `props` message). |
| Haiku | `chat-clarify-vague`, `chat-average-value-asks` | 4/5 each | The question came in the wrapped form and was not read as a clarification (`check:clarification`). Fixed by reading the wrapped form (design decision 3). |
| Haiku | `chat-person-means-owner` | 4/5 | One answer in words where a clarification was expected. Watched, not changed. |
| Haiku | `crm-won-amount-per-customer` | 3/5 | The identifier line with no word for "not recorded"; see `group-by-identifier` and later `filter-line-scope`. |
| Opus | `aw-top-vendors-by-spend` 3/5, `shop-customer-order-totals` 4/5, `shop-segment-category-matrix` 4/5 | | `result_values` and `uses_table` are check-side (extra columns, a Filter counted as a widget): handled by `full-run-check-fixes` (design decisions 3 and 4). The exact case-to-decision mapping was not re-derived here. |
| Opus | `shop-orders-by-city-ambiguous` | 4/5 | One run offered the option "Both, side by side", which is not a column; single run, no change. |
| Sonnet | `ent-chat-add-tickets-by-priority` | 4/5 | Selection check judged the tables named, not the result: `full-run-check-fixes` decision 5. |

After the change (`a63cdccc`):

| Model | Case | Runs | Root cause |
| --- | --- | --- | --- |
| Sonnet | `crm-filter-by-lead-name` | 3/5 full, 4/5 targeted | Built correctly, no assumption naming the Filter that was left out (`assumptions_include`: "more than 50"), 2 and 1 runs. Led to P2 of `full-run2-prompt-fixes`. Also `multiple_json` parse errors on this case (3 in the full run, 2 in the targeted set: a dashboard, "Wait", then a question), see `filter-line-build-first`. |
| Sonnet | `shop-headcount-per-manager`, `shop-customer-order-totals` | 4/5 each | First attempt with `assumptions` in `props` (`unknown_key`), then the single repair hit a hidden second issue (`invalid_value` on a column's `polarity`). Led to P1 of `full-run2-prompt-fixes`. |
| Sonnet | `aw-orders-by-status-ambiguous` | 2/5 | Built a dashboard with an assumption where a clarification was expected (`status ok`). No root cause found in this change; it reappears in the next records (open). |
| Haiku | `chat-clarify-vague` | 2/5 full, 4/5 targeted | Answered in words where a question was expected (status ok, outcome message). Led to P3 of `full-run2-prompt-fixes` (the clarification line shows the wrapped form). |
| Haiku | `chat-person-means-owner` | 4/5 | Same as in run 1. |
| Haiku | `crm-won-amount-per-customer` | 4/5 | As in run 1. |

## What it led to

The second full run kept Haiku and fixed Sonnet's three filter cases only in part, and it showed three new problems (`assumptions` in `props`, a Filter assumption, chat questions in words). They became `full-run2-prompt-fixes`.

## Runs

| Folder | Content |
| --- | --- |
| `before-d80d42f4/{h,s,o}-{s,n,aw}` | full run 1, three models |
| `targeted-s`, `targeted-h` | step 1 sets |
| `full-{h,s}-{s,n,aw}` | full run 2 at `a63cdccc` |
