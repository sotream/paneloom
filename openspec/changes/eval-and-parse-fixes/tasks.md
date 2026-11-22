## 1. Spec

- [x] 1.1 This change; `npx @fission-ai/openspec validate eval-and-parse-fixes --strict`
- [x] 1.2 Edit `table-selection`'s eval-harness delta: `selection_chosen_includes`, the view paths, `rpt_employee_headcount`, the offline-run count

## 2. Model layer

- [x] 2.1 `nullsOut`: the bucket, field and is_null value nulls in all three flows (chat no longer passes an option); tests for generate and edit, and for a null value of `eq` left to the validator
- [x] 2.2 `parse.ts`: the cause of `invalid_clarification`; the stray quote mend; tests, including the repair prompt's issue

## 3. Validator

- [x] 3.1 The messages of a null bucket and of a repeated DataTable column; tests

## 4. Eval harness

- [x] 4.1 Runner: record every call in start order; the selection record (`attempt` 0, `select@1`) and attempts mapped after it; test
- [x] 4.2 `selection_chosen_includes` (names from the selection answer, read with `parseSelection` in the runner); unit and runner tests
- [x] 4.3 `limit_at_most` and `result_values` with a BarChart's `top`; tests
- [x] 4.4 Cases: the view paths (`any_of`) of `ent-shipments-by-carrier`, `ent-web-orders-per-month` and `ent-chat-add-tickets-by-priority`, verified in execute mode; `selection_chosen_includes` on the model-selected cases
- [x] 4.5 Generator: `rpt_employee_headcount` in place of `rpt_employee_overtime`; `pnpm --filter @paneloom/evals gen:seeds`; `ent-overtime-by-department` back to the table only
- [x] 4.6 `chat-join-add-widget` accepts the market/country question; new case `chat-join-add-by-market` with its scripted answer; the simple-tier guard keeps the 89 hashes
- [x] 4.7 `pnpm --filter @paneloom/evals test` and `test:integration` green (execute mode of all tiers)

## 5. Docs

- [x] 5.1 `docs/model.md`: the execute-mode command for erp and enterprise, the `--debug-raw` selection record, the parser additions, the new case
