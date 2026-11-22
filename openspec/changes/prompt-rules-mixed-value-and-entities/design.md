## Context

What the model gets today (`packages/model/src/prompt.ts` on `main` at `5caaebdc`):

- `generate`, `repair`, `edit` and `edit-repair` (`systemMessage`): when a question is allowed, four clarification lines. The first is "If the answer cannot be given without a choice from the user, reply instead with { "clarification": … }. Ask when the request names no measure or criterion that the schema can answer (for example "the best ones" without saying best by what); otherwise do not ask." The other three cover a forecast, a filter-only request on a column with more than 50 values, and a library example of a forecast.
- `chat` and `chat-repair` (`chatSystemMessage`): a decision order, the clarification shape, and "Ask when the request names a column, a table or a measure that the schema does not have … Do not ask when the schema has the name or a column that plainly means it", then examples, the history rule, the forecast and the filter lines.
- `sharedRules` (all kinds, whether a question is allowed or not): the widget, query, assumptions, period, polarity and Filter rules, the join rules for the join versions, and the data-check lines of `schema-quality-signals` for the data-check versions.
- Four version families, chosen after the budget fit: plain `@6`/`chat@4`, join `@8`/`chat@6`, data checks `@9`/`chat@7`, both `@10`/`chat@8`.

What the diagnostic runs show (`debug-raw.jsonl` of the three models, 2026-11-21, prompt `generate@6`):

| Case | Haiku | Sonnet | Opus | What the wrong answers did |
| --- | --- | --- | --- | --- |
| `infra-average-value-per-host` | 0/5 | 0/5 | 0/5 | `avg(value)` by `host` with no `metric` filter in all 15 runs. The assumption names the mix ("Metric types … are mixed together"). Opus adds a Filter widget on `metric` (4 runs) or also groups by `metric` (1 run). |
| `crm-customer-lifetime-value` | 4/5 | 5/5 | 0/5 | `avg(amount)` where `stage = won` as "customer lifetime value", plus `sum(amount)` grouped by lead `name`. The assumption says "A customer is a lead with stage won" or "each won lead stands in for a customer". |

In both cases the model saw the problem and wrote it into an assumption, then answered anyway. The missing piece is not knowledge of the data. It is that the prompt never names this as a reason to ask, and the general line ends with "otherwise do not ask."

## Goals / Non-Goals

Goals: the model asks instead of averaging different quantities together, and asks instead of letting other rows stand in for a missing thing. Every case that names a kind, or names a thing the schema has under another name, is answered as it is today. (The first plan also kept the prompt byte for byte where no question is allowed; the amendment of 2026-11-22 below adds widget rules to every prompt, so that holds only with the new lines removed.)

Non-goals: no rule on how to filter a kind the request names. No change to `hd-the-urgent-ones`. No validator check (the validator cannot know what was asked). No schema-block field, no new data from the database.

## Why this is not `prompt-filter-mixed-metrics` again

`prompt-filter-mixed-metrics` (#358, superseded, `docs/eval-runs/prompt-filter-mixed-metrics.md`) added one line to `sharedRules`: when the request is about one quantity, filter the naming column to it with `eq`. It was measured on the five `infra-*` cases with `--no-category-values` (0/25 before and after) and on 15 default cases (75/75 to 73/75, `infra-top-3-cpu-hosts` 5/5 to 3/5 on `limit_at_most`). It was dropped because it fixed nothing and cost a case. This change differs on each point that made it fail:

| | Superseded rule | This change |
| --- | --- | --- |
| Request it targets | one that **names** a quantity ("average CPU") | one that names **none** ("average value") |
| Was there a failing case? | No. With category values on (the default), the five cases already passed 4 or 5 of 5. With them off, the model could not know the filter value, and no wording could supply it. | Yes. `infra-average-value-per-host` fails 0/5 on three models in the default setting, with the `metric` values in the schema block. |
| What the model must do | write a different query (a filter it already writes when it can) | answer with a question instead of a dashboard (its own assumptions show it sees the mix) |
| Where the text goes | `sharedRules`: every prompt, also with no question allowed, next to the query rules | the clarification block only: absent with no question allowed, away from the query rules |
| What it says about a named kind | how to filter it (`eq`, a value from samples or values) | only "is answered": no instruction that could change the query of a case that passes today |
| Measured on | Haiku only, two sets | three models on target and guard cases, then the full set on Haiku against the latest full record |

The superseded drop was on `infra-top-3-cpu-hosts`, a query-shape check (`limit_at_most`) next to a rule about the query. These lines do not touch the query rules. `infra-top-3-cpu-hosts` is in the guard set anyway. It is also known to be unstable on Haiku without any prompt change (3/3 to 2/5 in `docs/eval-runs/schema-quality-signals/`, `limit: 6` on a top-three request), so its reading has to name that.

## Decisions

### 1. The text

Three lines, the same in all six kinds:

```
- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names none of those kinds. The question asks which kind; the options are kinds from that column's values. Never add or average different kinds together and never pick one yourself. A request that names a kind is answered, and counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.
- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.
- Example from another domain: in a weather table where "figure" holds temperature, rainfall or wind speed, told apart by "kind", "average figure per station" is a question "Which figure?" with the options "Temperature", "Rainfall" and "Wind speed", while "average rainfall per station" is answered. In a clinic with only an appointments table and no patient column, "cost per patient" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients.
```

Each clause is there for a reason:

- "Also ask" leaves the "otherwise do not ask" of the first line in force for everything else. The lines add two named reasons and do not reopen asking in general.
- "never pick one yourself" covers the Opus run that grouped by `metric` and the runs that added a Filter: both still show a number nobody asked for as the answer.
- "A request that names a kind is answered" is the whole guard for the 11 `infra-*` cases that name CPU, memory or disk. It deliberately says nothing about how (the superseded lesson).
- "counting rows is not affected" guards `infra-readings-per-cluster` ("How many readings…") and `infra-direction-host-count`, which never aggregate the number column.
- The unit clause guards `hd-sla-by-priority-unit` (`sla_value` with `sla_unit`, expected answered with `sla_unit` shown). That is a number told apart by another column too, but one quantity.
- "the rows with one status, or a name column" names the two Opus stand-ins (won leads, grouping by lead `name`) in general words.
- "under another name, or a column that plainly means it" repeats the chat rule's guard. It keeps "deal" (a lead with an amount: `crm-won-amount`, `crm-largest-deal`, `crm-top-5-deals`, `crm-owner-leaderboard`, `chat-replace-selected`) and "person" (`chat-person-means-owner`) answered.
- The examples come from weather and a clinic, which no case uses. The library is avoided because its join example has a `members` table, which would contradict "no patient column" if the clinic were a library. "figure" is used instead of "reading" or "value" because both are seed or case words.

The `eval-measurement` rule "no table or column name, number or wording taken from a dataset in which the problem was found" is met: the lines name no seed table, column or value, and the `model-prompt` scenario searches for them.

### 2. Placement

- `generate`/`repair`/`edit`/`edit-repair`: directly after the first clarification line, before the forecast line.
- `chat`/`chat-repair`: directly after "Ask when the request names a column, a table or a measure that the schema does not have …", before the library example of a question.

One constant (for example `ASK_RULES`) holds the three lines and is spliced into both blocks. The three lines do not go into `sharedRules`. (The amendment puts four other lines there; see below.)

### 3. Versions (superseded by the amendment's id plan, below)

Four new tables, `clarifyPromptVersions` (11/9), `clarifyJoinPromptVersions` (12/10), `clarifySignalPromptVersions` (13/11) and `clarifySignalJoinPromptVersions` (14/12). The family is chosen exactly as today, and then `allowed ? clarify<family> : <family>`. 11 is the first number above the highest one in use (10).

Promise: with `priorClarifications` 2 or more, every kind returns exactly today's messages, ids and stats. An id therefore always names one text. With 0 or 1, the system message is today's plus the three lines, and the tests pin that (remove the lines and compare with the recorded hashes).

Rejected: bumping the four existing tables in place (`promptVersions.generate` 6 to 11 …). It is less code, but then an id seen in a trace with no question allowed would name a text that is not the one sent. It would also leave the old ids of the version tables no longer meaning what the specs say.

Rejected: putting the lines in `sharedRules`. That is the superseded change's placement, and it would add text to prompts that cannot ask.

### 4. Evals

- `infra-average-value-per-host` gains `options_among` `["cpu", "memory", "disk"]`. An option matches when it contains the word: "CPU", "CPU percent" and "cpu_percent" pass, "All metrics" fails. The scripted answer (CPU, Memory, Disk) already passes.
- `crm-customer-lifetime-value`: unchanged (`status_in` clarification, failed).
- New `chat-average-value-asks` (infra, chat, empty dashboard): the chat path gets the same lines and needs one case that measures them there.
- New `crm-won-amount-per-customer` (crm, unanswerable): a second request of the missing-entity kind, with a simpler measure than lifetime value. One case can be passed by learning that one phrase. It expects a question or a failure, as the lifetime value case does (the owner's decision of 2026-11-22).
- Scripted answers for both. The count goes from 103 to 105 in `cases.test.ts` (with `eval-and-parse-fixes`; 102 to 104 without it), and the offline run passes all.

The guard set, unchanged case files measured in task 5.1:

| Guard | Guards against |
| --- | --- |
| `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts`, `chat-add-first-message` | asking when the kind is named (generate, the superseded drop, chat) |
| `infra-readings-per-cluster` | asking on a count of rows |
| `hd-sla-by-priority-unit` | treating a unit column as mixed kinds |
| `crm-largest-deal`, `crm-owner-leaderboard` | treating "deal" as a missing thing |
| `chat-person-means-owner` | treating "person" as a missing thing in the chat |

Every other case is covered by the full Haiku run and `compare`.

## Amendment of 2026-11-22: views on step 2, question size, one column per alias, record lists

Approved by the owner on 2026-11-22, after `table-selection` landed (#602 to #607). The root-cause analyses of the billed Haiku runs on `main` (the simple tier ×5 and the `erp`/`enterprise` tiers ×5, `GENERATE_ATTEMPTS=1`, `--debug-raw`) found four misses that the prompt causes or allows. `eval-and-parse-fixes` (#608) fixes what the code, the harness and the cases cause; it changes no prompt text. These four are prompt rules, so they belong here.

### 5. The four rules and their evidence

| Rule | Evidence | Why a prompt rule |
| --- | --- | --- |
| View line (`sharedRules`) | Step 2 never says what a view is. The schema block carries `"kind": "view"` (`prompt.ts` passes `kind` through), but only the selection prompt (`select.ts`, the sentence "Prefer a view over tables when it answers the request", line 78) says to prefer one. With the view and its base tables both in the step-2 schema, Haiku built on the base tables 4 of 4 times in one case and on the view 5 of 5 in another: the choice is left to chance. | The step-2 model writes the query. The selection model can choose the view and the step-2 model still ignores it. "A stored query prepared in the database" says what a view is without claiming it is always curated (the seed also has a legacy view). #608 makes the three cases accept both paths (both are right), so this line is about consistency, not about passing those cases. |
| Question size (clarification block) | `crm-lead-name-filter-only` failed 3 of 5: each failed answer had options of 81 to 85 characters. `parseModelOutput` allows a question of at most 200 characters and options of at most 80, and the prompt states neither number. | #608 names the cause in the parse error, which helps a repair. With `GENERATE_ATTEMPTS=1` (the eval) and on the first attempt (every product call), only the prompt can stop it. |
| One column per alias (`sharedRules`) | `crm-direction-source-table` failed 2 of 5: the DataTable showed `total_amount` as a plain column and again as the delta column's field, which the validator rejects (`duplicate_value`). The case asks for two columns, the source and the delta. The product's delta cell shows only the change, not the value (`Delta.tsx`, `data-widgets.ts`), so the line says so: the model added the plain column to show the value. | #608 rewrites the validator's message for the repair. The rule makes the first answer right. |
| Record list without a bucket (`sharedRules`) | `crm-recent-leads` ("the ten most recent leads with name, stage and creation date"): the model put a `day` bucket on `created_at`. A bucket groups rows by period; a list of records shows when each record happened. | Nothing in the prompt or the catalog says that a list of records takes no bucket. The validator cannot reject it: a bucket on a DataTable dimension is valid for a table of counts per day. |

Each rule is one line, worded generally. One example line from another domain (a library: the ten latest loans, and late days against the average) covers the two DataTable rules, as the polarity rule has its delivery example. The view line has no example: it is a definition, and the selection prompt's sentence has none either. The question-size line has none: it states two numbers.

### 6. Catalog text or prompt rules (rule 3 and rule 4)

Both rules are about the DataTable, whose catalog `usage` (`packages/catalog/src/catalog.ts`) already says "A list of records has a dimension for every text, date or id column and no measure" and "A delta column shows the change of field against another measure". The rules could go there. They go into `sharedRules` instead:

- The DataTable `usage` is 1 199 characters, and the catalog test allows at most 1 200. Room would have to be made by cutting other text the model reads.
- The catalog text is also the generated `catalog.v2.json` and its JSON Schema export, which people and other tools read. A prompt rule changes the prompt only.
- Both reach the same six kinds, so neither is cheaper in the budget, and both need new prompt ids.

### 7. Placement

- View line: in `sharedRules`, directly after "Every array of a query is required, also when empty.", next to the query rule that says to use only tables listed in the schema. It is before the join rules, so the structure test of the join prompts (join rules after the query rule, before the assumptions rules) still holds.
- The two DataTable rules and their example: in `sharedRules`, directly after the Filter line, before the data-check lines.
- Question-size line: only where a question is allowed. In `generate`, `repair`, `edit` and `edit-repair` directly after the first clarification line, which gives the shape, and before the three question lines. In `chat` and `chat-repair` directly after the line that gives the clarification shape.

Every new line is a whole line, so the hash test can still remove the lines of this change and compare the rest with the hashes recorded before. The view line goes in every prompt, also for schemas with no view. A line used only when a view is in the block would double the families (16 tables instead of 8) to save about 200 characters. Rejected.

### 8. Ids

The view and DataTable lines are in `sharedRules`, so every system message of the six kinds changes, with or without a question allowed. The first plan's promise (with 2 or more earlier clarifications, today's ids and messages) no longer holds. Every family therefore gets a new id in both cases:

| Family | No question allowed | Question allowed |
| --- | --- | --- |
| plain | `generate@15` / `chat@13` | `generate@19` / `chat@17` |
| relations | `@16` / `@14` | `@20` / `@18` |
| data checks | `@17` / `@15` | `@21` / `@19` |
| both | `@18` / `@16` | `@22` / `@20` |

- The four existing tables take the new values in place (`promptVersions` 6 to 15, and so on). The old ids stay in `PromptId` for old traces and reports and are never built again, as `generate@7` was handled.
- The four `clarify*` tables of the first plan stay, with new numbers.
- 11 to 14 (9 to 12 for chat) are skipped. The paused #600 built those ids with the first plan's text, in its tests and pull request body. Reusing them for another text would make an id name two texts for anyone reading that branch.
- The only kind that gets no line is `select`: the selection prompt and its messages are unchanged by this change (`select@2` since `selection-answer-fixes`, #611, which added a line against prose; before it `select@1`).
- The hash test keeps its recorded hashes: it removes the lines of this change (all eight, as they apply) and compares.

### 9. The budget and table selection (superseded by section 11)

In short: schemas within about 2 700 characters of the budget now make one extra selection call instead of fitting, and the `shop` chat cases are about 570 characters under the chat budget, a fragile margin.

The first plan's three lines pushed the `shop` seed past the 18 000-character budget: its last tables were cut. With `table-selection` on `main`, that no longer cuts tables silently. `stats.tablesOmitted > 0` starts the selection step, and step 2 gets the tables it needs. The `shop` cases whose prompt no longer fits therefore run selection (`table-selection` task 10.1):

- each such `shop` scripted file gains a selection answer as its first response, always `{"tables": [...]}`; the three shop cases scripted as a clarification get the tables the request is about, and keep their step-2 clarification;
- the simple-tier guard of `table-selection` 4.5 (no selection prompt id, scripted files unchanged) moves to the seeds that still fit, `crm`, `infra` and `helpdesk` (74 older files).

Which `shop` cases select is measured offline by the implementer, not assumed: the `chat` budget (24 000) may still fit the chat cases. The list is pinned in the guard test. If a `crm`, `infra` or `helpdesk` case stops fitting, the implementer stops and asks. That would mean the rules are too long for the small seeds, and the fix is shorter text, not a moved guard.

The amendment adds about 1 000 characters to every prompt and about 150 more where a question is allowed, on top of the first plan's 1 500.

### 10. Measurement

The billed task (5.1) now covers the four rules and the shop selection. The owner set the cap to 30 USD in all on 2026-11-22. It is shared with the `table-selection` billed rerun, and the lead tracks the running total. The order (Haiku full, then Sonnet, then Opus) puts the cheapest complete evidence first, so a stop at 24 USD leaves a usable record.

Guards added for the new rules:

- `ent-view-account-revenue`: the view is the only right answer, so it must not drop.
- `ent-overtime-by-department`: the near-miss view `rpt_employee_headcount` has no `overtime_hours` (#608). A model that reads the view line as "always use a view" fails it. The line says "holds every column and row the request needs" for this reason; it also leaves out the legacy distractor view `rpt_orders_legacy`, which holds other rows.

### 11. Budget, step 2 and repairs (owner, 2026-11-22)

Measured offline on the implementation at the 18 000 budget:

| Family, question allowed | `generate` system | `repair` system (with the three lines) |
| --- | --- | --- |
| plain | 11 541 | 11 541 |
| relations | 13 716 | 13 716 |
| data checks | 13 244 | 13 244 |
| both | 15 419 | 15 419 |

Step 2 of `erp-spend-by-supplier-country` (both family) kept 2 of its 6 tables and left out the chosen `suppliers`, so the case failed offline. A repair with a previous answer of 6 000 characters did not fit at all (`prompt_too_large`), in every family.

Decisions, all three together:

- **Budget 24 000, Ollama context 16384.** 24 000 characters are about 8 000 tokens at three characters a token; with up to 3 072 output tokens that needs a context above 8192, so the default `numCtx` goes to 16384. The selection prompt keeps its own budget of 20 000 and still fits 8192 with its 256 output tokens.
- **Step 2 keeps the chosen tables.** The budget fit cuts tables from the end, so bridges and neighbours go first. When a pinned or chosen table would still be left out, the flow cuts the columns of the pinned and chosen tables: a key column and a column that matches the request stay, of the others each table keeps the largest common number that fits. A neighbour is left out, never cut. Each repair is fitted the same way on the step-2 schema, because it has less room.
- **No question lines in a repair.** A repair answers the listed issues of a given answer; the reasons to ask belong to the first answer. The repair keeps the size line: where a question is allowed, the flow accepts a clarification from a repair too. The id stays per kind (`repair@19` names the repair text, `generate@19` the generate text), so no id names two texts and no number changes.

## Risks / Trade-offs

- **Over-asking.** A model may read any value-and-category table as mixed, or any synonym as missing. The guards above are the measurement of that. The rule in `docs/model.md` and `eval-measurement` applies: a blocking drop is not merged, and a new wording is a new task.
- **The lines pass on Haiku but not on Opus** (or the reverse). The models failed differently: Opus "helps" with stand-ins, Haiku and Sonnet do not. Acceptance is per model on the targeted cases, so a one-model miss is visible and the owner decides.
- **`infra-top-3-cpu-hosts` is unstable on Haiku** on `main` already. Its reading names the `limit` it set, as the schema-quality-signals record did. `compare` treats a one-run drop at the same repeat as tolerated.
- **Prompt length**: about 2 700 characters more where a question is allowed (about 1 000 where none is). A schema that is within about 2 700 characters of the budget no longer fits, so it now makes one extra call, the selection, instead of being cut. The margin of the `shop` chat cases under the 24 000 chat budget is only about 570 characters, so a small later addition moves them to selection too; the guard test's list shows it. The cost of the full run grows by well under 10 %.
- **The view line on a near-miss view.** "Use the view" could pull the model to a view that does not hold the measure. The line says "holds every column and row the request needs", and `ent-overtime-by-department` guards it.
- **The record-list line on a table of counts.** A DataTable with a measure per day is not a list of records, and the line names "no measure". Every `table` case with a bucket is in the full Haiku run.
- **The shop moves to selection.** A selection miss on `shop` is a new failure mode for 16 cases. They are in the targeted set on every model.
- **Chat options** are at most 3. A column with four or more kinds gets three of them. The rule says "kinds from that column's values", not all of them.

## Migration

None. The old ids stay in `PromptId` for old traces and reports and are no longer built. Rollback is a revert of the model commit (and of the shop scripted files).
