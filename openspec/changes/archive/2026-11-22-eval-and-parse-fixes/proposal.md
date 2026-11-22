## Why

Two root-cause analyses of the billed Haiku runs of 2026-11-22 (the simple tier, 89 cases ×5, and the new erp/enterprise tiers ×5, both with `--debug-raw`) found failures that come from the code, the harness or the cases, not from the model's reading of the prompt. The owner approved these fixes on 2026-11-22. The prompt rules for the rest wait in the paused change `prompt-rules-mixed-value-and-entities` (#600). This change does not touch the text of any prompt: every prompt id and hash stays byte for byte.

Measured causes:

1. **`"bucket": null` in generate and edit.** 42 of the 69 failed first generate attempts had `"bucket": null` on a dimension with no time bucket. The chat flow reads that as no bucket; generate and edit did not. With the key left out, 37 of the 42 are valid. The validator's "Must be one of: hour, day, ..." also pushed one repair the wrong way: the model gave a text column a bucket (`crm-filter-by-stage-stays`). The same answers also hold `"field": null` on a `count` (3 attempts) and `"value": null` on an `is_not_null` condition (14 attempts), each costing a repair.
2. **A clarification error without a cause.** `crm-lead-name-filter-only` failed 3 of 5: each option was 81 to 85 characters, and the repair was told only "The clarification does not have the required shape". It wrote the same options again.
3. **`--debug-raw` off by one.** With table selection, the selection call's answer was written as attempt 1, so every attempt carried the answer before it and the last step-2 answer was lost.
4. **`selection_includes` does not measure the model.** It reads the step-2 schema, where the code adds neighbours and bridges, so it passed when the model left the table out.
5. **Case design.** `ent-shipments-by-carrier`, `ent-web-orders-per-month` and `ent-chat-add-tickets-by-priority` failed when the model used the curated view over the same rows. `ent-overtime-by-department` passed through the view `rpt_employee_overtime`, so it no longer tested column 110 of the wide table. `chat-join-add-widget` failed 3 of 5 on a fair question: a region of the shop is a `market` and a `country`. `infra-top-3-cpu-hosts` failed 3 of 5 with a BarChart of `top` 3 and `query.limit` 6 or 50, which shows three bars.
6. **A stray quote.** `chat-refuse-scoped-add` failed 1 of 5: both attempts ended `"...widget.","}`, which the parser did not mend.
7. **A repeated column.** `crm-direction-source-table` failed 2 of 5: after "`amount_delta` is not an alias", the repair pointed the delta column at `total_amount`, which a plain column already showed, then got "listed twice" with no hint.

## What Changes

- `model-prompt` (MODIFIED, whole "The prompt teaches joins only where there are relations"): `nullsOut` reads `"bucket": null` on a dimension, `"field": null` on a measure and `"value": null` on an `is_null`/`is_not_null` condition as absent, in generate, edit and chat alike. Before, the bucket was read as absent in chat only.
- `output-parsing` (ADDED "Parse errors that help the repair"): `invalid_clarification` names its cause (for example "option 2 has 83 characters; at most 80"), which reaches the repair prompt as its issue. The mender drops a stray quote after the last value.
- `dashboard-validation` (ADDED "Messages that point the repair the right way"): new messages for a null bucket and for a repeated DataTable column.
- `eval-harness`:
  - MODIFIED, whole "Checks": `limit_at_most` counts `min(query.limit, props.top)` for a BarChart (the owner decided that `top` is how many bars to show). `result_values` compares the bars a chart with `top` shows.
  - MODIFIED, whole "Fifteen join cases with scripted answers": `chat-join-add-widget` also accepts a question whose options are `market` and `country`.
  - ADDED: the sibling case `chat-join-add-by-market`, and the `--debug-raw` record of the selection call (`attempt` 0, `select@2`).
- `table-selection`'s own eval-harness delta (not archived yet), edited in place:
  - the check `selection_chosen_includes`, read by the eval runner from the selection answer (the product trace keeps counts only);
  - the curated view paths of three cases;
  - the view `rpt_employee_overtime` becomes `rpt_employee_headcount (employee_id, department, regular_hours)`, so `ent-overtime-by-department` has one path again;
  - `selection_chosen_includes` on the model-selected cases.
- `docs/model.md`: the execute-mode command for the erp and enterprise tiers, the selection record of `--debug-raw`, the two parser additions and the new case.

Why `rpt_employee_headcount`: the view stays a curated HR view with `department` and an hours column, so it is still a near miss that the model has to read past, but it cannot answer the question. Overtime then exists only in column 110 of the 150-column table, which is what the case is for. Rows per employee keep the generator's view code the same shape as the other views.

## Capabilities

### Modified Capabilities

- `model-prompt`: "The prompt teaches joins only where there are relations" (MODIFIED, whole).
- `output-parsing`: "Parse errors that help the repair" (ADDED).
- `dashboard-validation`: "Messages that point the repair the right way" (ADDED).
- `eval-harness`: "Checks" and "Fifteen join cases with scripted answers" (MODIFIED, whole); "A chat join case with one reading" and "The raw answers of a run with table selection" (ADDED). The table-selection parts are in `openspec/changes/table-selection/specs/eval-harness/spec.md`.

## Archive order

Archive after `table-selection`. If `prompt-rules-mixed-value-and-entities` (#600) lands first, its count of simple-tier cases (89 to 91) and this change's (89 to 90) add up to 92. The second to merge adjusts the counts in the tests and in `docs/model.md`.

## Impact

- `packages/model`: `nulls.ts`, `chat.ts` (no option), `parse.ts`. No prompt text and no prompt id changes.
- `packages/catalog`: two issue messages. Codes, paths and fields are unchanged.
- `packages/evals`: `runner.ts`, `checks.ts`, `cases.ts`, the generator and `seeds/enterprise.sql` (one view), ten case files, one new case with its scripted file. The 89 scripted files of the simple tier are unchanged. The case file of `chat-join-add-widget` changes, and its hash in `test/tester-main-hashes.json` is updated (an owner-approved case change).
- Billed runs: none in this change. The lead runs the erp and enterprise tiers in execute mode, as in `docs/model.md`.
