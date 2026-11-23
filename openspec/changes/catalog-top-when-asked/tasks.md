Implementation starts only after the owner approves this change. The work comes in this order, each one commit on its own branch, squash merged:
1. the implementer's pull request (sections 1 and 2);
2. the tester's (section 3);
3. the lead's record (section 4);
4. the closing (section 5).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only.
- No billed model run by the implementer or the tester. Section 4 is the lead's, with the owner's approval.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- The prompt pull request is not merged before the owner accepts the record of section 4.

## 1. Catalog and model (implementer)

- [ ] 1.1 `packages/catalog/src/catalog.ts`: in the BarChart `usage`, replace `top is how many bars show before the rest is folded into Other.` with `top, set only when the request names how many, is how many bars show before Other.` The note must equal the BarChart row of `prompt-builder` "The catalog description" word for word (392 characters). Rebuild `packages/catalog/schema/catalog.v2.json` with `pnpm --filter @paneloom/catalog build:schemas` and commit it. No other usage note changes.
- [ ] 1.2 `packages/model/src/prompt.ts`: set the eight version tables to the values of `prompt-builder` "Prompt versions of the top rule" (`generate` 55 to 62, chat 53 to 60). In `packages/model/src/types.ts`, `PromptId` gains the 48 ids and keeps every old one. The comments over the tables say that 47 to 54 (chat 45 to 52) are no longer built. `select.ts`, `flow.ts`, `parse.ts`, `promptLimits` and `selectionLimits` stay unchanged.
- [ ] 1.3 Record the hashes again from the new texts, with no undo and no old text rebuilt:
  - the 56 hashes of `packages/model/test/prompt-texts.test.ts`;
  - `join-prompt.test.ts`;
  - `selection-fit-same.test.ts`.

  `select.test.ts` must pass unchanged.
- [ ] 1.4 Bring the tests that pin the old BarChart note, the catalog length 2 922, a system-message length or a prompt id of a prompt built now to the new values, with the smallest change. List each one in the pull request body. Expected:
  - in `packages/model/test`: `prompt.test.ts`, `clarify-prompt.test.ts`, `chat.test.ts`, `generate.test.ts`, `selection-flow.test.ts`, `prompt-texts.test.ts`;
  - in `packages/evals/test`: `compare.test.ts`, `run-evals.test.ts`, `set.test.ts`, `debug-raw.test.ts`;
  - in `packages/backend/test`: `api.integration.test.ts`, `chat.integration.test.ts`.

  Ids read from committed reports stay. The `tester-*` files are the tester's (section 3), except where a test fails only on an id or a length. In that case, change the literal and name it in the body.
- [ ] 1.5 Run `pnpm --filter @paneloom/catalog test`, `pnpm --filter @paneloom/model test` and `pnpm --filter @paneloom/evals test`. The offline eval run (`paneloom-eval run`, scripted) passes every case. Paste into the pull request body:
  - the 56 system-message lengths against the bounds (design, decision 3), with the tightest margins;
  - the largest `shop` chat prompt (at most 20 100) and the smallest `simple`-tier spare (at least 4 400).

## 2. Docs (implementer)

- [ ] 2.1 `docs/model.md`:
  - "Prompt versions": the eight tables with the new ids;
  - a short note "Wording of `generate@55` … `chat@60`": why `top` is set only when asked, the old and new clause, +19 characters.

  `CHANGELOG.md` (Changed): the model sets a bar chart's `top` only when the request names how many bars; new prompt ids.

## 3. Tester (black-box, from the specs only)

- [ ] 3.1 The tester writes black-box tests from `prompt-builder` "The catalog description" (MODIFIED) and "Prompt versions of the top rule" only, without reading the implementation. The tests cover:
  - the BarChart block and its new note word for word, the old clause absent, 392 characters and within 20 to 400;
  - `describeCatalog()` at 2 941 characters, and the match with `catalog.v2.json`;
  - the 48 ids with 0, 1 and 2 earlier clarifications, for the four families and six kinds;
  - every system message is its earlier length plus 19 (the lengths written in as numbers), with the new note once;
  - the per-kind bounds (77 %, chat 80 %) for every kind, family and question setting;
  - `select@2` unchanged.

  Bring `tester-prompt-diet.test.ts` and the other `tester-*` files that pin the old note, the length or the ids to the new spec. After every run, check for orphaned `cli.js serve` processes under the worktree and kill them by PID.

## 4. The lead: eval measurement (billed, only with the owner's approval)

- [ ] 4.1 After the owner approves the spend, run the 36 cases of design decision 4 on the branch of sections 1 and 2, on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`. Settings: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`. Each model has three invocations, each with one `--case` per id:
  - the 9 AdventureWorks cases with `--execute` through `node packages/evals/scripts/adventureworks.mjs -- paneloom-eval run …`;
  - the 5 `erp` and `enterprise` cases with `--execute` on a throwaway PostgreSQL bound to 127.0.0.1 (`PANELOOM_EVAL_DATABASE_URL` in the environment only);
  - the 22 `simple`-tier cases static.

  `ent-fallback-timeout` is offline-only and is not selected. The estimate is about 6.9 USD (Haiku 0.16, Sonnet 2.31, Opus 4.40), with a range of 6 to 8.5. The shared cap is 55 USD, with a stop at 52; 28.84 is spent. Keep the running total from the `tokens` of each report, and stop before any run whose estimate would pass 52 USD, reporting what is done.
- [ ] 4.2 Acceptance, for the owner (`eval-measurement`; design decision 4):
  - no case that was 5 of 5 on a model in its latest committed record drops below 5 of 5 on it;
  - `aw-chat-add-scrap-by-reason` rises on Haiku and Sonnet and stays 5 of 5 on Opus;
  - every failed run has a root cause from `--debug-raw` in the record.

  A miss caused by the new clause gets a wording fix in this change and a new targeted run, not a rerun.
- [ ] 4.3 Commit `docs/eval-runs/catalog-top-when-asked/`. It holds:
  - `report.json` and `report.md` per run, but not `debug-raw.jsonl`;
  - the pass table against the latest records;
  - the spend table and the token sums against the latest records;
  - the root causes.

  Keys never go in a file.

## 5. Closing

- [ ] 5.1 Through `heavy.sh`: `pnpm check`, `pnpm build`, evals `test:integration`, and the backend `api` and `chat` integration tests that pin prompt ids, on a throwaway PostgreSQL bound to 127.0.0.1. Run the full suite once on `main` after the group lands.
- [ ] 5.2 Archive the change (`openspec archive catalog-top-when-asked`). Before that, check that no other open change modifies "The catalog description" of `prompt-builder`. If one landed in the meantime, rebuild the MODIFIED text on it.
- [ ] 5.3 Remove the worktrees and branches of this change once merged.
