## Why

The diagnostic evals of 2026-11-21 (9 cases, 5 runs each, `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`, `GENERATE_ATTEMPTS=1`, `--debug-raw`) left two kinds of miss that no prompt rule covers:

1. **A number column whose meaning depends on another column.** `infra-average-value-per-host` ("What is the average value per host?") failed 0 of 5 on all three models. The `metrics.value` column holds CPU, memory and disk percentages, told apart by `metric`. The case expects a question. Haiku and Sonnet averaged all metrics together in every run. Opus did the same in four runs, with a Filter on `metric` added, and in the fifth split by `metric`. The models knew: their own assumptions say "Metric types (cpu, disk, memory percent) are mixed together, not separated" and "cannot be averaged together meaningfully". The prompt never tells them that this is a reason to ask, and its only general clarification line for `generate` ends with "otherwise do not ask."
2. **A thing the schema does not record, stood in for by other rows.** `crm-customer-lifetime-value` ("What is the lifetime value per customer?") expects a question or a failure. The `crm` seed has only `leads`. Haiku asked 4 of 5 times and Sonnet 5 of 5. Opus answered 5 of 5 with "A customer is a lead with stage won", a KPI of the average won amount and a table grouped by lead `name`. Its own assumption said "The data has no customer table, so each won lead stands in for a customer". The `generate` prompt has no rule against this. The chat prompt has one for a missing column ("Ask when the request names a column, a table or a measure that the schema does not have"), but nothing that forbids letting a subset of rows stand in for a missing thing.

Opus also answered `hd-the-urgent-ones` with urgent = High/P1 (0 of 5). The owner considers that reading reasonable. It is handled as a change of the case in step 3, not here.

## What Changes

- **Three lines in the clarification rules** of all six prompt kinds, only where a question is allowed (`priorClarifications` below 2). The exact text is in `specs/model-prompt` and repeated in `design.md`:
  1. Ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column, and the request names none of those kinds. The options are the kinds. Never add different kinds together, never pick one. A request that names a kind is answered. Counting rows is not affected. A unit column (grams or kilograms) is not such a column.
  2. Ask when the request is per or about a kind of thing that no table records and no column identifies. Never let rows of another table, rows of one status, or a name column stand in for it. A thing the schema has under another name is answered.
  3. One example from another domain for each (a weather table, a clinic).
- **New prompt ids**, one per existing family, used only when a question is allowed: `generate@11`/`chat@9` (plain), `@12`/`chat@10` (relations), `@13`/`chat@11` (data checks), `@14`/`chat@12` (both). With 2 or more earlier clarifications, every kind returns exactly today's messages, ids and stats.
- **Evals**: `infra-average-value-per-host` gains `options_among` `cpu|memory|disk`, a tighter check. Two new cases: `chat-average-value-asks` (the same question in the chat) and `crm-won-amount-per-customer` (a second missing-entity request), with scripted answers. 89 cases become 91. No check of any case is removed or loosened.
- **A billed measurement by the lead**, with the owner's approval and cap: the target and guard cases ×5 on Haiku, Sonnet and Opus, then the full 91 ×5 on Haiku. Estimated at about 1.6 USD.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-prompt`: the three question lines (ADDED requirement).
- `prompt-builder`: the four `clarify*` version tables (ADDED). "Prompt versions for sources with relations" and "Prompt versions for schemas with data checks" now give their ids for the case where no question is allowed (MODIFIED).
- `eval-harness`: the tighter check and the two new cases (ADDED). "Static data checks of the seeds" now gives the prompt ids `generate@13` and `generate@11` (MODIFIED).

## Impact

- `packages/model/src/prompt.ts` (the lines, the tables, the id choice), `packages/model/src/types.ts` (`PromptId`), `packages/model/src/index.ts` (exports), and the model tests that pin ids.
- `packages/evals/cases`, `packages/evals/scripted`, `packages/evals/test/cases.test.ts` (91).
- `docs/model.md` (prompt versions and the new lines), `CHANGELOG.md`, and `docs/eval-runs/prompt-rules-mixed-value-and-entities/` (the lead's record).
- No change to the validator, the catalog, the schema block, introspection, egress, the backend, the app or the store. The prompt is about 1 500 characters longer when a question is allowed, which counts against the 18 000 and 24 000 character budgets.

## Out of scope

- `hd-the-urgent-ones` and any other change of what a case expects for a vague word (step 3).
- A rule for how to filter a kind that the request names. That was the superseded `prompt-filter-mixed-metrics` (see `design.md`). The cases that name a kind already pass on `main`.
- A seed with a second mixed-quantity table, or a seed where a negative measure is legitimate.

## Open questions for the owner

1. **Should `crm-won-amount-per-customer` expect a question or a failure, like the lifetime value case?** The alternative is to accept grouping by lead `name`. Recommendation: expect a question or a failure. A lead name names a prospect, not a customer with repeat purchases, which is the same reading the lifetime value case already makes.
2. **Should the lines also go into `edit` and `edit-repair`?** They share one clarification block with `generate` today. No eval case uses `edit`, so the lines would be unmeasured there. Recommendation: yes. One text for all kinds is the repository's pattern, and splitting the block would cost more than it saves.
3. **Before-side runs on Sonnet and Opus for the guard cases.** No report of them exists at the current prompts. Recommendation: no before runs. The guards are judged absolutely (at least 4 of 5 each), and Haiku is judged by `compare` against `docs/eval-runs/schema-quality-signals/full-haiku/`. A before run would roughly double the targeted cost (about +1 USD).
4. **Spend cap for task 5.1.** The estimate is about 1.6 USD in all. Cap: ______ USD (left blank for the owner).
