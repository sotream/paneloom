Implementation starts only after the owner approves this change. The work is the Engineer's pull request (sections 1, 2 and 4, one commit), then the tester's (section 3), the lead's record (section 5) and the closing pull request (section 6). Each is one commit on its own branch, squash merged. No AI attribution in a commit or a pull request; no real credential; test values only. No billed model run by the Engineer or the tester (section 5 is the lead's, with the owner's approval). Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`. The prompt pull request is not merged before the owner accepts the record of section 5 (`eval-measurement` "Accepting a prompt that only gets shorter").

## 1. Model and catalog (Engineer)

- [x] 1.1 `packages/model/src/prompt.ts`: the texts of `model-prompt` "The shortened system text", word for word, in the order of the templates (copy each line from the spec, without the 6-character marker column):
  - `sharedRules`: the widget, query and view lines; `JOIN_RULES` (six lines) when `join`; a blank line; the assumptions line (two openings: "The replacement widget" for `edit`, "Every widget except a Filter" otherwise), the period, polarity and Filter lines; the three table lines; `SIGNAL_RULES` (three lines) when `sig`. The line "Every array of a query is required, also when empty." and `SIZE_RULE` no longer exist on their own;
  - `systemMessage`: the new intro and answer lines as given; with a question allowed, the clarification shape line, then `ASK_RULES` (not in `repair` or `edit-repair`), the forecast line, the filter-only line; no separate forecast example line;
  - `chatSystemMessage`: the new lines as given; no "A widget is …" line and no "The answer has exactly one of these shapes." line; one nulls line (`'- Never write "bucket": null, "table": null or "joins": []: leave the key out.'` with relations, `'- Never write "bucket": null: leave the key out.'` without); with a question allowed: decision order, clarification shape, missing name, `ASK_RULES` (not in `chat-repair`), the genre example, the words line, the history line, the forecast line, the filter-only line;
  - the clarification shape may be one helper for the two flows (`user`, `2 to 4`; `person`, `2 or 3`), the injection line one helper over the tag list;
  - `select.ts`, `flow.ts`, `parse.ts` and `promptLimits` unchanged
- [x] 1.2 `packages/model/src/catalog-description.ts`: the format of `prompt-builder` "The catalog description" (one `Component <name>: <usage>` line, one size-and-data line, one props line; enums as `a|b|c`; the column limit only where it binds; the new layout line)
- [x] 1.3 `packages/catalog/src/catalog.ts`: the five `usage` notes word for word from the same requirement; rebuild `packages/catalog/schema/catalog.v2.json` with `pnpm --filter @paneloom/catalog build:schemas` and commit it
- [x] 1.4 Versions: the eight tables of `prompt-builder` "Prompt versions of the shortened text" (47 to 54, chat 45 to 52); `types.ts` `PromptId` gains the 48 ids and keeps every old one; the comments over the tables say which ids are no longer built
- [x] 1.5 Hash tests (design, decision 5):
  - delete `packages/model/test/change-lines.ts` and every use of `withoutChange`, `undoChange`, `oldId`, `filterOldId`;
  - `join-prompt.test.ts` and `selection-fit-same.test.ts`: record the hashes again from the new texts and ids, same inputs, no undo;
  - new `packages/model/test/prompt-texts.test.ts`: the 56 hashes of the system messages (7 shapes × 4 families × 0 or 2 earlier clarifications) from fixed fixtures, and the scenarios of `model-prompt` "The shortened system text" (word for word, rules present, no question allowed, seed words) and the per-kind size scenario (23 %, chat 20 %) with the lengths before this change written into the test as numbers;
  - `select.test.ts` passes unchanged
- [x] 1.6 The other tests that pin the old text, an old id or the old catalog text, brought to the new text with the smallest change (new line constants, new ids, the undo removed), each listed in the pull request body: `prompt.test.ts`, `clarify-prompt.test.ts`, `signal-prompt.test.ts`, `chat.test.ts`, `generate.test.ts`, `generate-retries.test.ts`, `selection-flow.test.ts`, and the tester's `tester-clarify-prompt.test.ts`, `tester-filter-rule.test.ts`, `tester-signal-prompt.test.ts` (their coverage is the tester's to extend in section 3). On the prototype 233 model tests failed, all in these files
- [x] 1.7 `pnpm --filter @paneloom/model test` and `pnpm --filter @paneloom/catalog test` pass; the offline measurement of the per-kind size scenario (23 %, chat 20 %) is pasted into the pull request body (the table of design "Context", recomputed)

## 2. Evals (Engineer)

- [x] 2.1 `packages/evals/test/step-two-fit.test.ts` ("a repair with a long previous answer cuts columns, not a chosen table"): the shorter text leaves room, so the test no longer cuts columns. Give it a longer previous answer or a wider fixture so that it cuts columns again, and keep its assertion
- [x] 2.2 Tests that pin a prompt id literal (`compare.test.ts`, `run-evals.test.ts`, `set.test.ts`, `debug-raw.test.ts`, `tester-prompt-rules-mixed.test.ts`, and the backend `api.integration.test.ts` and `chat.integration.test.ts`) get the new literal where the id is the one of a prompt built now, and only that; ids read from committed reports stay
- [x] 2.3 No case, scripted answer or seed changes; `tester-main-hashes.json` and the simple-tier guard pass unchanged. `pnpm --filter @paneloom/evals test` and the offline run (`paneloom-eval run`, scripted) pass 106 of 106; the offline margins of the `shop` chat cases (about 4 400 characters) go into the pull request body

## 3. Tester (black-box, from the specs only)

- [x] 3.1 The tester agent writes black-box tests from the specs only, without reading the implementation: `model-prompt` "The shortened system text", `prompt-builder` "Prompt versions of the shortened text" and the MODIFIED "The catalog description". They cover: every line word for word, once, in its place, per kind, family, question setting and scoped or unscoped turn; no `[Q]` or `[A]` line and no `clarification` with 2 earlier clarifications; no ask line in a repair; the seed word lists; the per-kind size bound (23 %, chat 20 %) per kind and family; the 48 ids with 0, 1 and 2 earlier clarifications; `select@2` unchanged; the catalog blocks, the layout line, no `variants:` line, the five usage notes and their 20 to 400 characters, the match with `catalog.v2.json`. The tester also reviews the Engineer's changes to the three `tester-*` files of 1.6. After every run, check for orphaned `cli.js serve` processes under the worktree

## 4. Docs (Engineer)

- [x] 4.1 `docs/model.md`:
  - "Prompt versions": the eight tables with the new ids, the old ids never built again;
  - a short "Wording of `generate@47` … `chat@52`" note: the owner rule of 2026-11-22, the methods, the sizes before and after, what is not cut;
  - "The budget": the new system message sizes and the margins (24 500 unchanged);
  - the hash tests: recorded hashes of the new texts, no undo of old texts.

  `CHANGELOG.md` (Changed): the system prompts are about a quarter shorter with the same rules; the catalog text is more compact; new prompt ids.

## 5. The lead: eval measurement (billed, only with the owner's approval)

- [x] 5.1 After the owner approves the spend: full runs of every case on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`, on the branch of sections 1 and 2: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, the `simple` tier static, the `erp` and `enterprise` cases with `--execute`. Estimate about 12.2 USD (Haiku 0.25, Sonnet 3.8, Opus 8.2; design, decision 8). The cap is the owner's 35 USD, stop at 32, shared with the AdventureWorks real-schema task; the lead keeps the running total from the `tokens` of each report and stops before a run whose estimate would pass the stop line, reporting what is done — Done: run1 and run2 full on all three models, run3 to run5 targeted on Haiku and Sonnet; about 24.3 USD in total (`docs/eval-runs/prompt-diet/README.md`).
- [x] 5.2 Acceptance, for the owner (`eval-measurement` "Accepting a prompt that only gets shorter"): no case that was 5 of 5 on a model in the latest records (`prompt-rules-mixed-value-and-entities`, `filter-rule-and-case-fixes`, `table-selection/rerun`) drops below 5 of 5 on it; a case with no record on a model reaches at least 4 of 5; `compare --min-repeat 5` of the full Haiku run against `prompt-rules-mixed-value-and-entities/after` shows no blocking drop; every failed run has a root cause from `--debug-raw` in the record, traced to a line of the per-line table of the design where it has one. A miss caused by the new text gets a wording fix in this change and a targeted run of the cases that guard that line, on the models that missed — Done: the owner accepted on run5 (Sonnet 100 %, Haiku 98.5 %; the two Haiku misses are case issues for `eval-case-fairness`); every miss has its root cause and fix in the README.
- [x] 5.3 Commit `docs/eval-runs/prompt-diet/` with the reports (`report.json`, `report.md`, not `debug-raw.jsonl`), the compare output, the spend table, the token sums against the latest records (the measured saving) and the readings; keys never in a file — Done: `docs/eval-runs/prompt-diet/` holds the reports of run1 to run5 (no `debug-raw.jsonl`), `compare-haiku-run2/`, the spend, the token sums and the readings.

## 6. Closing (Engineer)

- [x] 6.1 `pnpm check`, `pnpm build`, `pnpm --filter @paneloom/evals test:integration` and the backend integration tests that pin prompt ids, through `heavy.sh`; the full suite once on `main` after the group lands — Done on the branch after the merge of `main` (2847f850), through `heavy.sh`: `pnpm check`, `pnpm build`, evals `test:integration` (43) and the backend `api` and `chat` integration tests (62) on a throwaway PostgreSQL bound to 127.0.0.1. The full suite once on `main` follows the merge.
- [x] 6.2 Archive the change (`openspec archive prompt-diet`); before archiving, check that no other open change modifies "The catalog description" of `prompt-builder`; if one landed in between, rebuild the MODIFIED text on it
- [x] 6.3 Remove the worktrees and branches of this change once merged
