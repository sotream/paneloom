# prompt-diet: eval record

The measurement of `openspec/changes/prompt-diet` (tasks 5.1 to 5.3; `eval-measurement` "Accepting a prompt that only gets shorter"). The shortened system text was run on Anthropic (`--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`). Each failed run was read from `--debug-raw`, and each miss traced to the text got a wording fix in this change followed by a new targeted run. Only `report.json` and `report.md` are committed; the raw answers (`debug-raw.jsonl`) and keys are not.

Folders: `run<n>/<model>-<set>`, where `h` is `claude-haiku-5-5`, `s` is `claude-sonnet-5-5` and `o` is `claude-opus-5-5`. The sets are:
- `s`: the 93 `simple` cases, static.
- `n`: the 11 `erp` and `enterprise` cases, with `--execute`; `erp-fallback-filter` and `ent-fallback-timeout` are offline-only and skipped.
- `t`: a targeted set, static.

`compare-haiku-run2/compare.md` is `paneloom-eval compare --min-repeat 5` of `run2/h-s` against `docs/eval-runs/prompt-rules-mixed-value-and-entities/after`.

## Runs and pass rates

| Run | Text (commit, ids) | Haiku | Sonnet | Opus |
| --- | --- | --- | --- | --- |
| run1 | `6274dc8f` (`generate@27`–`@34`, `chat@25`–`@32`), full | simple 90/93 cases, 456/465 runs (98.1 %); erp+ent 11/11, 55/55 | simple 92/93, 464/465 (99.8 %); erp+ent 55/55 | simple 93/93, 465/465 (100 %); erp+ent 55/55 |
| run2 | `d55511a7` (same ids, restored lines), full | simple 92/93, 464/465 (99.8 %); erp+ent 55/55 | simple 91/93, 459/465 (98.7 %); erp+ent 55/55 | simple 93/93, 465/465 (100 %); erp+ent 55/55 |
| run3 | `0ca6efe0` (`@35`–`@42`, chat `@33`–`@40`), 17 targeted cases | 15/17, 80/85 (94.1 %) | 17/17, 85/85 (100 %) | not run |
| run4 | `125006d3` (question tables `@43`–`@46`, chat `@41`–`@44`), 27 targeted cases | 26/27, 134/135 (99.3 %) | 26/27, 133/135 (98.5 %) | not run |
| run5 | `57601fad` (`@47`–`@54`, chat `@45`–`@52`), 27 targeted cases | 25/27, 133/135 (98.5 %) | 27/27, 135/135 (100 %) | not run |

The `57601fad` text is the one that is merged (the merge of `main` changes no prompt text). The targeted sets of run4 and run5 have 27 cases: every case that missed in an earlier run, plus the chat cases and the cases that guard the restored lines.

## Root causes and fixes

Every failed run below was read from `--debug-raw`.

**run1 (`6274dc8f`).** Four misses, each traced to a line the diet had cut.
- Haiku `chat-clarify-vague`, 0 of 5. The genre example had lost the full clarification JSON of "show the top ones", and the words line had lost "if you would suggest, it is a clarification".
- Haiku `crm-won-amount-per-customer`, 2 of 5. The not-recorded line had lost "a kind of thing", and "Never let …" was no longer its own sentence.
- Haiku `hd-sla-by-priority-unit`, 4 of 5. The unit clause was folded into the sentence before it.
- Sonnet `crm-owner-leaderboard`, 4 of 5. The data-check line said "count the column that identifies them" instead of "count them by the column that identifies them".
- Separately, Sonnet wrote prose around the JSON (`prose_around_json` on first attempts).

Fix (`d55511a7`): those lines were restored, and the output contract got back `main`'s "Reply with exactly one JSON value and nothing else".

**run2 (`d55511a7`).**
- Sonnet `crm-filter-by-lead-name`, 0 of 5. This is the failure `filter-rule-and-case-fixes` had fixed: the second half of the filter-only line had been shortened to "With a measure or a widget too, build that under the Filter rule above".
- Sonnet `crm-leads-by-source`, 4 of 5. The model used count_distinct on a `unique` column.
- Haiku `chat-average-value-asks`, 4 of 5. Haiku wrapped the question in `"outcome": "clarification"`; this also happened on 9 first attempts.
- Sonnet wrote `assumptions` as one string 5 times.

Fix (`0ca6efe0`, new ids):
- `main`'s "When it also asks for a measure or a widget, build that and follow the Filter rule above" is back in both filter-only lines.
- The data-check line now says "count rows, not count_distinct".
- The chat clarification shape says it has no `"outcome"`.
- The assumptions shape is a list.

**run3 (`0ca6efe0`).**
- Haiku `chat-clarify-vague` went 0 of 5, then 5 of 5 with repairs, then 1 of 5. Root cause: the diet broke `main`'s chat decision structure (`docs/model.md`, "Wording of `chat@4`").
- Haiku `crm-won-amount-per-customer`, 4 of 5. The not-recorded line and the clinic example were still shorter than `main`'s.

Fix (`125006d3`):
- The chat lines from "Decide in this order." to the Words bullet are `main`'s, word for word, with the size of a question as its own chat line.
- The not-recorded line and the clinic example take back `main`'s wording.
- The owner set the size bound per kind.

**run4 (`125006d3`).** Every chat case passed.
- Sonnet `crm-filter-by-lead-name`, 3 of 5: it still asked. The generate clarification shape said "If the answer needs a choice" instead of `main`'s "cannot be given without a choice". Its "Ask when …" clause and the first half of the filter-only line were also shorter than `main`'s.
- Haiku `hd-sla-by-priority-unit`, 4 of 5. A DataTable column label had 27 characters, then 28 after the repair (`too_big`; the limit is 24). The diet had cut "1 to 24 characters" from the DataTable usage note.

Fix (`57601fad`, new ids):
- The generate question block takes back `main`'s opening, "(for example "the best ones" without saying best by what)" and `main`'s whole filter-only line.
- The DataTable note takes back `main`'s "label is the header text, 1 to 24 characters, readable, with the unit after a comma".
- The owner relaxed the `generate`/`edit` bound to 23 %.
- The repair's issue message, "Must be at most 24.", does not say characters. That is a separate validator fix.

**run5 (`57601fad`).** Sonnet passes 100 %, Haiku 98.5 %. Haiku's two single misses are reasonable questions that the check `options_among` refuses:
- `infra-average-value-per-host`: the option "All three, shown separately per host".
- `chat-join-add-widget`: the option "Order amount (orders)".

They go to the `eval-case-fairness` change as case issues, not prompt issues.

## Acceptance

- `compare --min-repeat 5` of `run2/h-s` against `prompt-rules-mixed-value-and-entities/after` (`compare-haiku-run2/compare.md`) reports no blocking drop. There is one tolerated drop, `chat-average-value-asks` 5/5 → 4/5, which was traced and fixed above.
- Every case that missed in run1 or run2 passed 5 of 5 in a later targeted run, except the two run5 case issues above.
- Opus was not rerun after run2, where it was at 100 % on both sets. The full three-model baseline of the merged text is the `eval-case-fairness` run after the merge.

## Tokens: the measured saving

The cases common to run2 and the latest committed records on `main`. These are the sums over all runs of `tokens` in `report.json`. run2 is the `d55511a7` text; the merged text is about 1 % to 5 % longer than it in the question-allowed shapes.

| Model, set | Latest record | Cases | Input | Output | Cache read |
| --- | --- | ---: | --- | --- | --- |
| Haiku, simple | `prompt-rules-mixed-value-and-entities/after` | 92 | 324 333 → 336 501 (+3.8 %) | 280 209 → 293 029 (+4.6 %) | 2 096 069 → 1 684 125 (−19.7 %) |
| Haiku, erp+ent | `prompt-rules-mixed-value-and-entities/h-new` | 11 | 433 986 → 446 445 (+2.9 %) | 35 927 → 37 669 (+4.8 %) | 217 185 → 170 245 (−21.6 %) |
| Sonnet, simple | `prompt-rules-mixed-value-and-entities/s-t` | 29 | 167 177 → 159 880 (−4.4 %) | 59 456 → 57 042 (−4.1 %) | 681 768 → 535 839 (−21.4 %) |
| Sonnet, erp+ent | `prompt-rules-mixed-value-and-entities/s-e` | 5 | 239 505 → 243 030 (+1.5 %) | 10 271 → 10 478 (+2.0 %) | 101 269 → 84 301 (−16.8 %) |
| Opus, simple | `prompt-rules-mixed-value-and-entities/o-t` | 29 | 160 795 → 161 181 (+0.2 %) | 63 201 → 64 677 (+2.3 %) | 672 662 → 535 839 (−20.3 %) |
| Opus, erp+ent | `prompt-rules-mixed-value-and-entities/o-e` | 5 | 239 136 → 242 616 (+1.5 %) | 11 217 → 11 108 (−1.0 %) | 100 720 → 83 029 (−17.6 %) |

On Anthropic the system message is cached, so the saving shows up as 17 % to 22 % fewer cache-read tokens. The uncached input (request, schema, history) and the output stay within a few per cent. On the selection tiers (`erp`, `enterprise`), the uncached input is a little higher, likely because step 2 now fits more schema into the same budget. Where there is no cache (Ollama, most `openai-compatible` servers), the whole system message is input on every call.

## Spend

| Run | USD |
| --- | ---: |
| run1 (`6274dc8f`, three models, full) | 11.108 |
| stopped Haiku run on `e02598c6` (before the review restores) | about 0.3 |
| run2 (`d55511a7`, three models, full) | 11.084 |
| run3 (`0ca6efe0`, Haiku and Sonnet, 17 cases) | 0.364 |
| run4 (`125006d3`, Haiku and Sonnet, 27 cases) | 0.695 |
| run5 (`57601fad`, Haiku and Sonnet, 27 cases) | 0.717 |
| **Total for this change** | **about 24.3** |
