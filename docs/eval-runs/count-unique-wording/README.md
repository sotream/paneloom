# count-unique-wording: eval record

The measurement of `openspec/changes/count-unique-wording` (tasks 3.1 to 3.5). One line of `SIGNAL_RULES` changed: `with "unique" count rows, not count_distinct.` became `with "unique" use count, not count_distinct.` Only the four data-check tables moved (`generate@87` to `@90`, `chat@85` to `@88`). Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Run on 25 November, by the orchestrator. Anthropic: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`, the `aw-*` cases through `scripts/adventureworks.mjs`. Groq: `--provider openai-compatible`, `GENERATE_ATTEMPTS=1`, `--repeat 3`, `--execute`, `--debug-raw`. `h-*` is Haiku 5.5, `s-*` Sonnet 5.5, `o-*` Opus 5.5; `-main` is the SQL-seeded datasets (19 cases), `-aw` AdventureWorks (8 cases): 27 cases in all, the 24 of `join-depth-and-names` design 7 plus `crm-total-leads`, `crm-leads-per-month`, `crm-funnel-by-stage`.

**The Groq part is incomplete and does not settle the question.** Many Groq runs ended in `provider_http_error` (429, and 400 on `gpt-oss-20b`) because of the free-tier limits, so they measure nothing; the counts are below. A free Groq re-run is queued; until it is done, task 3.1 and 3.2 stay open. The "after" reports print the model as `unknown` (the model name was not set in the environment of those runs); the folder names say which model it is.

## Anthropic (task 3.3): no drop

Prompt ids in the reports: `generate@89` and `@90`, `chat@88`, `repair@90` (`generate@75` is the unchanged older table some cases use).

| Model | `-main` (19 cases, 95 runs) | `-aw` (8 cases, 40 runs) | Total | USD |
| --- | --- | --- | --- | --- |
| Haiku | 95 / 95 | 40 / 40 | 135 / 135 (100 %) | 0.122 |
| Sonnet | 95 / 95 | 40 / 40 | 135 / 135 (100 %) | 1.940 |
| Opus | 95 / 95 | 40 / 40 | 135 / 135 (100 %) | 3.838 |

Token sums (input / output / cache read) per set are in `report.json`; USD from the run's cost sheet: Haiku 0.053 (aw) + 0.069 (main), Sonnet 0.832 + 1.108, Opus 1.616 + 2.222. Total 5.901 USD, against an estimate of 5.5. Running total 57.67 + 5.901 = 63.571 USD (cap 75). Every case passed 5/5 on all three models, so no case is below the latest record and no failed run needs a root cause. There is no separate Anthropic "before": the acceptance is "no drop below the latest record" (`join-depth-and-names`, `group-by-identifier`), which holds.

## Groq (tasks 3.1, 3.2): partial

10 cases, 3 runs each, 30 runs per model and phase. "Errored" is a run that never got an answer.

| Model | before | after | Errors before | Errors after |
| --- | --- | --- | --- | --- |
| `gpt-oss-120b` | 26 / 30 (86.7 %) | 25 / 30 (83.3 %) | 1 x 429 | 2 x 429 |
| `gpt-oss-20b` | 24 / 30 (80.0 %) | 18 / 30 (60.0 %) | 4 x 400, 2 x 429 | 10 x 429, 2 x 400 |
| `qwen3.8-27b` | 26 / 30 (86.7 %) | 24 / 30 (80.0 %) | 4 x 429 | 5 x 429 |

Prompt ids: the "before" reports show `generate@77`/`@86`, `chat@75`; the "after" reports `generate@89`/`@90`, `chat@87`.

A first "before" attempt on `gpt-oss-120b` (3 cases, 10 runs each) was stopped by the daily limit: 25 of 30 runs 429. It is kept as `groq/quota-blocked-first-attempt-gpt-oss-120b-before` and measures nothing.

### The pattern the change targets: `count_distinct` on a `"unique"` id

Counted from `debug-raw.jsonl` (counts only; `count_distinct` in the answer of a case that expects `count`):

| Model | before | after |
| --- | --- | --- |
| `gpt-oss-120b` | 2 runs (`crm-funnel-by-stage`) | 1 run (`crm-total-leads`) |
| `gpt-oss-20b` | 0 | 0 |
| `qwen3.8-27b` | 0 | 0 |

(`crm-created-in-month` also holds `count_distinct` on `gpt-oss-120b` before; the case passed, the use is allowed there.) So the pattern fell from 2 runs to 1 on the only model that showed it, and it is not gone: one `gpt-oss-120b` run still wrote `count_distinct` for `crm-total-leads`. The 20b and qwen runs that finished show none, and their errors hide up to 12 and 5 runs.

### Failed runs and root causes

| Model | Case | before | after | Root cause |
| --- | --- | --- | --- | --- |
| `gpt-oss-120b` | `crm-funnel-by-stage` | 1/3 | 3/3 | Two runs used `count_distinct` on the `"unique"` id: the pattern of this change. Gone after. |
| `gpt-oss-120b` | `crm-total-leads` | 3/3 | 1/3 | One run `count_distinct` on a `"unique"` id (`uses_aggregation: no measure uses count`): the new wording did not stop it. One run 429. Matches design "Open questions" 1: an example for `unique` is the next step. |
| `gpt-oss-120b` | `crm-top-5-deals` | 2/3 | 3/3 | One run built no DataTable (`has_component`, `limit_at_most`, `result_row_count`). Model quality, not the data-check line; absent after. |
| `gpt-oss-120b` | `chat-add-first-message` | 3/3 | 2/3 | An assumption of a BarChart holds a number that looks like data (`assumptions_present`). Model habit, unrelated to the count line. |
| `gpt-oss-120b`, `qwen3.8-27b` | `shop-customer-order-totals` | 2/3 (120b, 1 x 429), 2/3 (qwen, 1 x 429) | 1/3 (120b), 1/3 (qwen) | `result_values` mismatch: 60 of 61 rows (names that share a label were merged, the report's "Merged names" line) and, on qwen, 100 rows (no limit or no aggregation). Hard case on Groq; not the count line. |
| all three | various | | | 429 and 400 provider errors: no root cause in the prompt. Counted in the table above. |

Acceptance on Groq (design "Measurement"): "the three count cases do not drop on any model and the `count_distinct`-on-unique misses go". Not met on `gpt-oss-120b` `crm-total-leads`, and the errors make the 20b and qwen "after" figures unusable. This is why the Groq tasks stay open.

## What it led to

The change was merged and the Anthropic models are unaffected. The open question stays open: if the free Groq re-run still shows `count_distinct` on `unique`, add a `unique` example (about +60 characters) as a follow-up change with its own ids.

## Runs

| Folder | Content |
| --- | --- |
| `anthropic/{h,s,o}-{main,aw}` | the 27 cases on three models, `--repeat 5` |
| `groq/<model>/{before,after}` | 10 cases, `--repeat 3`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` |
| `groq/quota-blocked-first-attempt-gpt-oss-120b-before` | stopped by the daily limit, kept for the record |
