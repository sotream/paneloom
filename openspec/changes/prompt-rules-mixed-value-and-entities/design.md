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

Goals: the model asks instead of averaging different quantities together, and asks instead of letting other rows stand in for a missing thing. Every case that names a kind, or names a thing the schema has under another name, is answered as it is today. Where no question is allowed, the prompt stays byte for byte what it is today.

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

One constant (for example `ASK_RULES`) holds the three lines and is spliced into both blocks. Nothing goes into `sharedRules`, so the prompts with no question allowed are untouched.

### 3. Versions

Four new tables, `clarifyPromptVersions` (11/9), `clarifyJoinPromptVersions` (12/10), `clarifySignalPromptVersions` (13/11) and `clarifySignalJoinPromptVersions` (14/12). The family is chosen exactly as today, and then `allowed ? clarify<family> : <family>`. 11 is the first number above the highest one in use (10).

Promise: with `priorClarifications` 2 or more, every kind returns exactly today's messages, ids and stats. An id therefore always names one text. With 0 or 1, the system message is today's plus the three lines, and the tests pin that (remove the lines and compare with the recorded hashes).

Rejected: bumping the four existing tables in place (`promptVersions.generate` 6 to 11 …). It is less code, but then an id seen in a trace with no question allowed would name a text that is not the one sent. It would also leave the old ids of the version tables no longer meaning what the specs say.

Rejected: putting the lines in `sharedRules`. That is the superseded change's placement, and it would add text to prompts that cannot ask.

### 4. Evals

- `infra-average-value-per-host` gains `options_among` `["cpu", "memory", "disk"]`. An option matches when it contains the word: "CPU", "CPU percent" and "cpu_percent" pass, "All metrics" fails. The scripted answer (CPU, Memory, Disk) already passes.
- `crm-customer-lifetime-value`: unchanged (`status_in` clarification, failed).
- New `chat-average-value-asks` (infra, chat, empty dashboard): the chat path gets the same lines and needs one case that measures them there.
- New `crm-won-amount-per-customer` (crm, unanswerable): a second request of the missing-entity kind, with a simpler measure than lifetime value. One case can be passed by learning that one phrase. It expects a question or a failure, as the lifetime value case does (the owner's decision of 2026-11-22).
- Scripted answers for both. The count goes from 89 to 91 in `cases.test.ts`, and the offline run passes all.

The guard set, unchanged case files measured in task 5.1:

| Guard | Guards against |
| --- | --- |
| `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts`, `chat-add-first-message` | asking when the kind is named (generate, the superseded drop, chat) |
| `infra-readings-per-cluster` | asking on a count of rows |
| `hd-sla-by-priority-unit` | treating a unit column as mixed kinds |
| `crm-largest-deal`, `crm-owner-leaderboard` | treating "deal" as a missing thing |
| `chat-person-means-owner` | treating "person" as a missing thing in the chat |

Every other case is covered by the full Haiku run and `compare`.

## Risks / Trade-offs

- **Over-asking.** A model may read any value-and-category table as mixed, or any synonym as missing. The guards above are the measurement of that. The rule in `docs/model.md` and `eval-measurement` applies: a blocking drop is not merged, and a new wording is a new task.
- **The lines pass on Haiku but not on Opus** (or the reverse). The models failed differently: Opus "helps" with stand-ins, Haiku and Sonnet do not. Acceptance is per model on the targeted cases, so a one-model miss is visible and the owner decides.
- **`infra-top-3-cpu-hosts` is unstable on Haiku** on `main` already. Its reading names the `limit` it set, as the schema-quality-signals record did. `compare` treats a one-run drop at the same repeat as tolerated.
- **Prompt length**: about 1 500 characters (about 400 tokens) more where a question is allowed. On a wide schema, the last table can be cut a little sooner (`stats.truncated` says so). The cost of the full run grows by well under 10 %.
- **Chat options** are at most 3. A column with four or more kinds gets three of them. The rule says "kinds from that column's values", not all of them.

## Migration

None. The old ids stay in `PromptId` and are still built where no question is allowed. Rollback is a revert of the model commit.
