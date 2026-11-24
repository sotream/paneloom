Implementation starts only after the owner approves this change. The work is four implementer pull requests (sections 1 to 4, in that order; 3 and 4 may run in parallel after 2), then the tester's (section 6), docs (section 5, may go with 4) and the lead's measurement (section 9). Each pull request is one commit on its own branch, squash merged, with feature code and small tests. A separate tester agent writes the black-box tests from the specs afterwards. No AI attribution in a commit or a pull request; no real credential; test values only. No billed model run by an implementer or the tester. Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`. No new step-2 prompt rule in this change. #600 stays paused until section 10.

## 1. Model: catalog, selection prompt and filter (Engineer)

- [x] 1.1 `packages/model/src/types.ts`: `PromptId` gains `select@1` (then `select@2`, `selection-answer-fixes`); `Trace.selection?` with the shape of `dashboard-generation` "The trace"; `Selection = { via, tables, total }`; `selection?` on `GenerationResult`, `EditResult` and `ChatResult` (every variant)
- [x] 1.2 New `packages/model/src/select.ts` (one file): `scoreTables` (tokenizer, the stop list as one constant, plurals, prefix match, scores, the view bonus of 2), `orderColumns(table, request)`, `buildSelectionPrompt`, `selectionLimits`, `selectionPromptVersions`, and `stepTwoSchema(schema, chosen, pinned, request)` (pinned, chosen, bridges, neighbours, cap 12, column order; views add no neighbours and are never dropped for that). Reuse `escapeJson`, the input checks of `prompt.ts` (export the helpers rather than copy them) and `relationCandidates`' filters for refs. Export from `index.ts`
- [x] 1.3 Selection answer validation: `parseModelOutput`'s JSON extraction, the `{"tables"}` shape, exact names, dedupe, cap 8, clarification under `clarificationAllowed`
- [x] 1.4 Unit tests: the scenarios of `prompt-builder` "The table selection prompt" and of `table-selection` "The fallback filter" and "The schema of step 2", including the view marking and the view preference sentence, the 200 × 150 and 2000-table fits, hostile names, the `ceil(chars/3) + 256 <= 8192` bound over a generated sweep of sizes, and no sample, value or data-check key in any catalog. `join-prompt.test.ts` and `signal-prompt.test.ts` unchanged and green

## 2. Model: the flows (Engineer)

- [x] 2.1 `flow.ts`: `runSelection(provider, opts, input)`. It makes one call with `maxOutputTokens` 256, its own time limit (`min(selectionLimits.timeoutMs, callTimeoutMs)`, always within the total limit), the same abort and traceparent wiring as `runEngine`, the outcome mapping of `table-selection` "The validated selection", and the filter fallback. It returns the step-2 schema, `selection` and `trace.selection`. Provider errors other than a timeout end the flow as today
- [x] 2.2 `generate.ts`: build `generate` on the full schema; when `stats.tablesOmitted > 0`, run the selection once in `generateDashboard` (before the attempts loop, also for `attempts` 1) and pass the step-2 schema to `generateOnce` for both `generate` and `repair`; a selection clarification ends the call as `status: "clarification"`; `mergeTraces` keeps the one `selection` and puts `select@2` first in `promptIds`; `selection` on every result. The validator keeps the full schema
- [x] 2.3 `edit.ts` and `chat.ts`: the same, with the pinned tables of `table-selection` "The schema of step 2" (the widget's base table and joins; scoped chat first; unscoped chat after the chosen ones); a chat selection clarification is `outcome: "clarify"` with at most 3 options, as the chat keeps
- [x] 2.4 Tests with the scripted provider: every scenario of `table-selection` and of `dashboard-generation` "The trace"; that a fitting schema gives the same `provider.calls` as before (record from `main` first, like the hash test); one selection per call over `attempts` 3 and a repair

## 3. Backend and panel (Engineer)

- [x] 3.1 `api/generate.ts` (generate and point edit) and `api/chat.ts`: pass `selection` through in the body; chat stores it in the assistant message's `detail` (`detailOf`) and returns it with the turn; the history sent to the model stays text only
- [x] 3.2 `api/budgets.ts` `settleTokens`: add `trace.selection.usage`; a test with both usages. The structured log line of a generation adds `selection.via`, `selection.sent`, `selection.total` and `selection.durationMs` (counts only)
- [x] 3.3 `packages/frontend` chat panel: the muted line of `chat-panel` "The panel says which tables were looked at" and "Admins get a hint about views on a large source", from the turn's `detail.selection`, kept after a reload; texts are the Engineer's proposal (the Designer checks the built app after merge; a change is a delta). Component test for the three `via` texts, the "and k more" cut and no line without `selection`
- [x] 3.3a The admin hint of `chat-panel` "Admins get a hint about views on a large source": admins only, `total` at least 50, the hint ends with a plain-text pointer to "Large databases" in the docs and has no link until the docs have a public address; component tests for admin, editor, viewer and 49 against 50. The text is the Engineer's proposal and the Designer checks it after merge
- [x] 3.4 Route tests: `generation-api` "The tables considered are in the answer" with the fake model, and a chat route test that the line's data survives a reload; run the tester browser suites with `A11Y_BROWSER` (they skip silently otherwise)

## 4. Evals: tiers, generated seeds, cases (Engineer)

- [x] 4.1 `packages/evals/src/generated-seeds.ts`: the deterministic generator (fixed-seed PRNG) for `erp` (45 tables) and `enterprise` (200 tables, 12 wide of 80 to 160 columns, the distractor families, the target positions and the 6 views of `eval-harness` "Generated seeds for the medium and heavy tiers", created in the same SQL file); the script `gen:seeds` writes `seeds/erp.sql` and `seeds/enterprise.sql`; a unit test that the committed files equal the output; the static data (`seedSchemas`, `seedCategoryValues`, `seedDistinct`, `seedSignals`) from the same model
- [x] 4.2 `DatasetName` gains `erp` and `enterprise`; `tierOf`; `loadSeed` and execute mode accept both; `seeds.integration.test.ts` loads them into Postgres and compares introspection with the static data, the views' `kind` included (and records the load time; keep it under 30 s)
- [x] 4.3 The thirteen cases of `eval-harness` "Cases for table selection" with scripted files (selection answer first); `scriptedProviderForCase` maps `{"selectionTimeout": true}` to an entry that waits for the abort, and the runner lowers the selection time limit for scripted runs so the case runs fast; expected values from queries on the loaded seeds
- [x] 4.4 Checks `selection_includes` and `selection_via`; the report's per-case `selection`, `summary.byTier` with the catalog maxima, the selection tokens in `tokens`, the `toMarkdown` tier lines; `--dataset` (repeatable) in `paneloom-eval run`; `compare` reads missing fields as absent
- [x] 4.5 The simple-tier guard: a test that runs the 89 existing cases offline and asserts no `select@2` in any trace and no change to their scripted files (hash the `scripted/` files of the existing ids against the values recorded from `main`)
- [x] 4.6 `pnpm --filter @paneloom/evals test` and `test:integration` through `heavy.sh`: 102 of 102 offline, execute mode green
- [x] 4.7 Record the measured catalog sizes of the offline run per tier (chars, `ceil(chars/3)`, against 8192) in `docs/model.md` (section 5.1)
- [x] 4.8 Fix of three case-design bugs found by the first billed Haiku run (approved by the owner on 2026-11-22): `ent-overtime-by-department` accepts the view `rpt_employee_overtime` or the table; the `erp` generator makes `purchase_orders.total_amount` the sum of its lines (every order has a line), `erp-spend-by-supplier-country` accepts both paths with values from the reloaded seed; `offlineOnly` cases (`erp-fallback-filter`, `ent-fallback-timeout`) are skipped, listed in `report.skipped`, with a real provider; `ent-fallback-timeout` gains `selection_includes`
- [x] 4.9 Edited by `eval-and-parse-fixes` (owner, 2026-11-22; that change's tasks): the view `rpt_employee_overtime` becomes `rpt_employee_headcount` without `overtime_hours`, so `ent-overtime-by-department` is back to the table only; `ent-web-orders-per-month`, `ent-shipments-by-carrier` and `ent-chat-add-tickets-by-priority` accept their curated view; the check `selection_chosen_includes`

## 5. Docs (Engineer, with section 4 or right after)

- [x] 5.1 `docs/model.md`: a "Table selection" section covering:
  - when it runs (only when tables do not fit), the two steps, `select@2` and `selectionLimits`;
  - the catalog format and its cut order;
  - the filter and its known ceilings (English stop list, no synonyms, two hops only through the model's picks);
  - join neighbours and pinning, wide tables and the 60-column limit, the note the person sees, the trace and report fields;
  - the per-tier size table (from 4.7);
  - `num_ctx` (the selection prompt fits 8192 with 256 output tokens; the step-2 prompt is unchanged), the 30 s fallback for slow local models, and embeddings as the later option;
  - views: marked in the catalog, preferred by the prompt and the filter, no neighbours;
  - the recommendation for large databases: create views for the main business questions and grant the read-only role `SELECT` on those views only, so the schema fits and selection is not needed (no new code: introspection lists only what the role can read);
  - "Running the evals" (tiers, `--dataset`, the generated seeds, `gen:seeds`)
- [x] 5.2 `docs/security.md` and `docs/threat-model.md`: what the selection call sends (table names, visible column names, relation targets, counts; never types, values, samples, row counts, data checks, constraint names or key columns; hidden columns never), with evidence paths that exist (`packages/model/src/select.ts`, the egress test). Add a sentence to the Egress text of `docs/model.md`. `CHANGELOG.md` (Added: table selection for large sources)
- [x] 5.2a `docs/data-sources.md`: a "Large databases: give Paneloom views" section (the section the admin hint points to), with a short example of grants on Postgres (`GRANT SELECT ON <view> TO <role>`, with no grant on the base tables; the view owner's rights cover the read) and MySQL (`SQL SECURITY DEFINER` views); it says that the role then sees only those views and that a view has no foreign keys, so put the joins in the view
- [x] 5.3 `docs/spec.md`: if its model section describes the prompt as one call with the schema cut to the budget, add one sentence for the selection step (no change to section 6, whose categories are unchanged)

## 6. Tester (black-box, from the specs only)

- [x] 6.1 The tester agent writes black-box tests from `table-selection`, `prompt-builder` "The table selection prompt", `model-provider` "Egress", `dashboard-generation` "The trace", `generation-api` "The tables considered are in the answer", `chat-panel` "The panel says which tables were looked at" and the four `eval-harness` requirements, without reading the implementation. They cover: (ticked 2026-11-22: done in the merged pull requests; closing steps run at the archive pull request, full suite by the lead on main right after)
  - the fit boundary (a schema one table over and one table under the budget);
  - byte-for-byte calls for fitting schemas;
  - every fallback trigger, and one selection per call over repair and attempts;
  - chat and edit pinning, bridges, relations within the chosen set, and the wide-column order;
  - views: the catalog mark, the filter bonus, no neighbours, and the admin hint by role and threshold;
  - no data value, hidden column or data-check key in any selection request, using canaries;
  - no names in traces and reports;
  - the token settlement;
  - the panel line in the browser suites with `A11Y_BROWSER`;
  - the generated seeds' determinism and integration equality.

  After every run, check for orphaned `cli.js serve` processes under the worktree and kill them by PID

## 7. Review (lead)

- [x] 7.1 A review by a different model than the implementer of each pull request, against the specs. Merge when green; scoped test tiers per changed files, and the full suite once on `main` after the group (ticked 2026-11-22: done in the merged pull requests; closing steps run at the archive pull request, full suite by the lead on main right after)

## 8. Closing (Engineer)

- [x] 8.1 `pnpm check`, `pnpm build`, `pnpm test:integration`, `pnpm --filter @paneloom/evals test:integration` through `heavy.sh`; the full suite once on `main` after the group lands (ticked 2026-11-22: done in the merged pull requests; closing steps run at the archive pull request, full suite by the lead on main right after)
- [x] 8.2 Archive the change (`openspec archive table-selection`). The open change `prompt-rules-mixed-value-and-entities` modifies other requirements, so the order is free; the MODIFIED texts were built on `main` at `e7ad70b0` (ticked 2026-11-22: done in the merged pull requests; closing steps run at the archive pull request, full suite by the lead on main right after)
- [x] 8.3 Remove the worktrees and branches of this change once merged (ticked 2026-11-22: done in the merged pull requests; closing steps run at the archive pull request, full suite by the lead on main right after)

## 9. The lead: eval measurement (billed, only with the owner's approval)

- [x] 9.1 Approved by the owner on 2026-11-22 with a cap of 25 USD in all (stop and report when the running total, added up from `tokens` of each report, reaches 20 USD; nothing above 25 USD; no rerun to improve a number). Runs, `GENERATE_ATTEMPTS=1`, `--repeat 5`, Haiku first; Sonnet and Opus only if no Haiku tier is below 80 %:
  - **simple**: the full 89 cases on `claude-haiku-5-5` (the guard; the prompt ids are unchanged, so it shows the selection did not leak in), and a 20-case guard subset (all `shop-*`, all `chat-*` except two, `crm-customer-lifetime-value`) on `claude-sonnet-5-5` and `claude-opus-5-5`;
  - **medium** and **heavy**: the 13 new cases on all three models.

  Estimated at the lead's rates in `docs/eval-runs/schema-quality-signals/README.md`, from the Anthropic pricing reference (Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20 USD per million input / output / cache-read tokens; check current prices; adaptive thinking adds output), with about 11 000 input tokens per new-tier run (selection plus step 2). Corrected by `prompt-rules-mixed-value-and-entities` on 2026-11-22: the earlier text cited `docs/model.md`, which gives no prices, and used other rates.

  | Run | Cost |
  | --- | --- |
  | Haiku simple | about 0.25 USD |
  | Haiku new tiers | about 0.1 USD |
  | Sonnet guard and new tiers | about 2 to 3 USD |
  | Opus guard and new tiers | about 4 to 6 USD |
  | **Total** | **about 6.5 to 9.5 USD** |
- [x] 9.2 Acceptance, for the owner to judge (accepted by the owner 2026-11-22, with the reading in docs/eval-runs/table-selection/README.md):
  - simple tier: no blocking drop in `paneloom-eval compare` against the latest Haiku report, and no `select@2` in any report;
  - medium and heavy: each new case passes at least 4 of 5 on each model, the unanswerable cases do not build from a distractor, and the fallback cases are 5 of 5;
  - latency: median selection at most 2.5 s on Haiku, 4 s on Sonnet and 6 s on Opus;
  - `maxCatalogTokensEst + 256` at most 8192 in every tier.

  A miss is read from `--debug-raw` and written into `docs/model.md`. A wording change of the selection prompt is a new task with `select@2`, not a silent edit
- [x] 9.3 Commit `docs/eval-runs/table-selection/` with the reports, the spend, the per-tier sizes and latencies, and the readings; keys never in a file

## 10. Hand-off to #600

- [x] 10.1 After this change lands, resume `prompt-rules-mixed-value-and-entities`. Its longer rules push the `shop` seed past the budget, so the shop cases then run selection: its tasks gain "add a selection answer as the first response of each shop scripted file that now selects, and move the guard of 4.5 to the seeds that still fit". Record this on the #600 pull request (ticked 2026-11-22: done in the merged pull requests; closing steps run at the archive pull request, full suite by the lead on main right after)
