## Why

The diagnostic evals of 2026-11-21 (9 cases, 5 runs each, `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`, `GENERATE_ATTEMPTS=1`, `--debug-raw`) left two kinds of miss that no prompt rule covers:

1. **A number column whose meaning depends on another column.** `infra-average-value-per-host` ("What is the average value per host?") failed 0 of 5 on all three models. The `metrics.value` column holds CPU, memory and disk percentages, told apart by `metric`. The case expects a question. Haiku and Sonnet averaged all metrics together in every run. Opus did the same in four runs, with a Filter on `metric` added, and in the fifth split by `metric`. The models knew: their own assumptions say "Metric types (cpu, disk, memory percent) are mixed together, not separated" and "cannot be averaged together meaningfully". The prompt never tells them that this is a reason to ask, and its only general clarification line for `generate` ends with "otherwise do not ask."
2. **A thing the schema does not record, stood in for by other rows.** `crm-customer-lifetime-value` ("What is the lifetime value per customer?") expects a question or a failure. The `crm` seed has only `leads`. Haiku asked 4 of 5 times and Sonnet 5 of 5. Opus answered 5 of 5 with "A customer is a lead with stage won", a KPI of the average won amount and a table grouped by lead `name`. Its own assumption said "The data has no customer table, so each won lead stands in for a customer". The `generate` prompt has no rule against this. The chat prompt has one for a missing column ("Ask when the request names a column, a table or a measure that the schema does not have"), but nothing that forbids letting a subset of rows stand in for a missing thing.

The amendment of 2026-11-22, approved by the owner after `table-selection` landed, adds four more rules. They come from the root-cause analyses of the billed Haiku runs on `main` (evidence in `design.md`, sections 5 to 10):

3. **Step 2 does not know what a view is.** With a curated view and its base tables both in the step-2 schema, Haiku used the base tables 4 of 4 times in one case and the view 5 of 5 in another. Only the selection prompt says to prefer a view.
4. **A question longer than the parser allows.** `crm-lead-name-filter-only` failed 3 of 5 with options of 81 to 85 characters. The parser allows 80, and the prompt does not say so.
5. **One alias shown twice.** `crm-direction-source-table` showed `total_amount` as a plain column and again as the delta column's field (the delta cell shows only the change, so the model added the value).
6. **A bucket in a list of records.** `crm-recent-leads` put a day bucket on the creation date of a "ten most recent" list.

Opus also answered `hd-the-urgent-ones` with urgent = High/P1 (0 of 5). The owner considers that reading reasonable. It is handled as a change of the case in step 3, not here.

## What Changes

- **Three lines in the clarification rules** of all six prompt kinds, only where a question is allowed (`priorClarifications` below 2). The exact text is in `specs/model-prompt` and repeated in `design.md`:
  1. Ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column, and the request names none of those kinds. The options are the kinds. Never add different kinds together, never pick one. A request that names a kind is answered. Counting rows is not affected. A unit column (grams or kilograms) is not such a column.
  2. Ask when the request is per or about a kind of thing that no table records and no column identifies. Never let rows of another table, rows of one status, or a name column stand in for it. A thing the schema has under another name is answered.
  3. One example from another domain for each (a weather table, a clinic).
- **Four lines in the shared rules** of all six kinds, with or without a question allowed (amendment): what a view is and that it is used when it holds every column and row the request needs; one column per alias, since a delta column shows only the change of its field; a list of records shows its date or time column without a bucket; one library example for the two DataTable rules. **One line in the clarification rules** where a question is allowed: a question is at most 200 characters, an option at most 80. The texts are in `specs/model-prompt`. The catalog text does not change (`design.md`, section 6).
- **New prompt ids** for every family, with and without a question allowed: `generate@15`/`chat@13` to `@18`/`@16` without, `@19`/`@17` to `@22`/`@20` with (`design.md`, section 8). The old ids are no longer built. `select@2` is unchanged.
- **The shop seed runs table selection.** *(Superseded by decision 7: with the budget of 24 000 the shop fits and does not select.)* With the longer text its schema no longer fits the 18 000-character budget, so its cases go through `table-selection`.
- **Evals**: `infra-average-value-per-host` gains `options_among` `cpu|memory|disk`, a tighter check. Two new cases: `chat-average-value-asks` (the same question in the chat) and `crm-won-amount-per-customer` (a second missing-entity request), with scripted answers. The count grows by two (105 with `eval-and-parse-fixes`, 92 in the simple tier). No check of any case is removed or loosened.
- **A billed measurement by the lead**, with the owner's approval: the full set ×5 on Haiku, then the target and guard cases (now also those of the amendment and the `shop` cases) ×5 on Sonnet and Opus. Estimated at about 7 USD (6 to 10 with adaptive thinking), within a cap of 30 USD that is shared with the `table-selection` rerun.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-prompt`: the three question lines, the question-size line, and the view and DataTable lines (three ADDED requirements).
- `prompt-builder`: the eight version tables of this change (ADDED "Prompt versions of the question and widget rules"). "Prompt versions for sources with relations" and "Prompt versions for schemas with data checks" now give the new ids (MODIFIED).
- `eval-harness`: the tighter check and the two new cases (ADDED). "Static data checks of the seeds" now gives the prompt ids `generate@21` and `generate@19` (MODIFIED). "Three schema tiers" (from `table-selection`, MODIFIED): the shop selects, and the guard covers the seeds that fit.

## Impact

- `packages/model/src/prompt.ts` (the lines, the tables, the id choice), `packages/model/src/types.ts` (`PromptId`), `packages/model/src/index.ts` (exports), and the model tests that pin ids.
- `packages/evals/cases`, `packages/evals/scripted` (the two new files, and a selection answer first in each shop file that now selects), `packages/evals/test/cases.test.ts` and the simple-tier guard test.
- `docs/model.md` (prompt versions and the new lines), `CHANGELOG.md`, and `docs/eval-runs/prompt-rules-mixed-value-and-entities/` (the lead's record).
- No change to the validator, the catalog, the schema block, the selection prompt, introspection, egress, the backend, the app or the store. The prompt is about 1 000 characters longer everywhere, and about 2 650 longer where a question is allowed. This counts against the 18 000 and 24 000 character budgets. On `shop` it starts table selection.

## Out of scope

- `hd-the-urgent-ones` and any other change of what a case expects for a vague word (step 3).
- A rule for how to filter a kind that the request names. That was the superseded `prompt-filter-mixed-metrics` (see `design.md`). The cases that name a kind already pass on `main`.
- A seed with a second mixed-quantity table, or a seed where a negative measure is legitimate.

## Decisions of the owner (2026-11-22)

The owner approved this change on 2026-11-22 with these answers to its open questions:

1. `crm-won-amount-per-customer` expects a question or a failure (`status_in` clarification, failed), as `crm-customer-lifetime-value` does.
2. The lines go into `edit` and `edit-repair` too: one text for all six kinds.
3. No before-side runs on Sonnet or Opus. On those models every target and guard case must pass at least 4 of 5. Haiku is judged by `paneloom-eval compare` against `docs/eval-runs/schema-quality-signals/full-haiku/`.
4. The billed measurement (task 5.1) has a cap of 10 USD in all. The lead stops and reports at 80 % (8 USD). No rerun to improve a number. *(Superseded by decision 6.)*

## Decisions of the owner (2026-11-22, amendment)

5. The four rules of the amendment are added to this change, now that table selection has landed.
6. The billed measurement has a cap of 30 USD in all, shared with the `table-selection` billed rerun; the lead tracks the running total and stops and reports at 24 USD. No rerun to improve a number.

## Decisions of the owner (2026-11-22, budget and repair)

The implementation found two problems with the text above (`design.md`, section 11):

- With the longer text, step 2 of `erp-spend-by-supplier-country` left out the chosen table `suppliers`: a schema with relations and data checks, where a question is allowed, had a system message of 15 419 of the 18 000 characters.
- With a question allowed, the never-cut parts of a repair (system message, request, previous answer of up to 6 000 characters) no longer fit 18 000, so `prompt_too_large` ended the call instead of a repair.

The owner decided all three of these together:

7. `promptLimits.budgetChars` goes from 18 000 to 24 000 for `generate`, `repair`, `edit` and `edit-repair` (the chat budget is 24 000 already), and the Ollama default `numCtx` from 8192 to 16384. The selection budget stays 20 000. With it the `shop` seed fits again and does not select; its scripted files stay as they are.
8. Step 2 never leaves out a pinned or chosen table while cutting columns can keep it (`table-selection` "The schema of step 2").
9. The repair kinds carry no question lines: a repair fixes a given answer. They keep the size line, because a repair where a question is allowed may answer with one.
