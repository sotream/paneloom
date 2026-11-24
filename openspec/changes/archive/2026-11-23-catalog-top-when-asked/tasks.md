Implementation starts only after the owner approves this change. The work comes in this order, each one commit on its own branch, squash merged:
1. the implementer's pull request (sections 1 and 2);
2. the tester's (section 3);
3. the lead's reading of the baseline (section 4);
4. the closing (section 5).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only.
- No billed model run by the implementer or the tester. No billed run is part of this change: it is measured by the `eval-case-fairness` baseline (owner decision).
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- The prompt pull request may merge before the baseline; the baseline runs on `main` after it lands.

## 1. Catalog and model (implementer)

- [x] 1.1 `packages/catalog/src/catalog.ts`: in the BarChart `usage`, replace `top is how many bars show before the rest is folded into Other.` with `top, set only when the request names how many, is how many bars show before Other.` The note must equal the BarChart row of `prompt-builder` "The catalog description" word for word (392 characters). Rebuild `packages/catalog/schema/catalog.v2.json` with `pnpm --filter @paneloom/catalog build:schemas` and commit it. No other usage note changes.
- [x] 1.2 `packages/model/src/prompt.ts`: set the eight version tables to the values of `prompt-builder` "Prompt versions of the top rule" (`generate` 55 to 62, chat 53 to 60). In `packages/model/src/types.ts`, `PromptId` gains the 48 ids and keeps every old one. The comments over the tables say that 47 to 54 (chat 45 to 52) are no longer built. `select.ts`, `flow.ts`, `parse.ts`, `promptLimits` and `selectionLimits` stay unchanged.
- [x] 1.3 Record the hashes again from the new texts, with no undo and no old text rebuilt:
  - the 56 hashes of `packages/model/test/prompt-texts.test.ts`;
  - `join-prompt.test.ts`;
  - `selection-fit-same.test.ts`.

  `select.test.ts` must pass unchanged.
- [x] 1.4 Bring the tests that pin the old BarChart note, the catalog length 2 922, a system-message length or a prompt id of a prompt built now to the new values, with the smallest change. List each one in the pull request body. Expected:
  - in `packages/model/test`: `prompt.test.ts`, `clarify-prompt.test.ts`, `chat.test.ts`, `generate.test.ts`, `selection-flow.test.ts`, `prompt-texts.test.ts`;
  - in `packages/evals/test`: `compare.test.ts`, `run-evals.test.ts`, `set.test.ts`, `debug-raw.test.ts`;
  - in `packages/backend/test`: `api.integration.test.ts`, `chat.integration.test.ts`.

  Ids read from committed reports stay. The `tester-*` files are the tester's (section 3), except where a test fails only on an id or a length. In that case, change the literal and name it in the body.
- [x] 1.5 Run `pnpm --filter @paneloom/catalog test`, `pnpm --filter @paneloom/model test` and `pnpm --filter @paneloom/evals test`. The offline eval run (`paneloom-eval run`, scripted) passes every case. Paste into the pull request body:
  - the 56 system-message lengths against the bounds (design, decision 3), with the tightest margins;
  - the largest `shop` chat prompt (at most 20 100) and the smallest `simple`-tier spare (at least 4 400).

## 2. Docs (implementer)

- [x] 2.1 `docs/model.md`:
  - "Prompt versions": the eight tables with the new ids;
  - a short note "Wording of `generate@55` … `chat@60`": why `top` is set only when asked, the old and new clause, +19 characters.

  `CHANGELOG.md` (Changed): the model sets a bar chart's `top` only when the request names how many bars; new prompt ids.

## 3. Tester (black-box, from the specs only)

- [x] 3.1 The tester writes black-box tests from `prompt-builder` "The catalog description" (MODIFIED) and "Prompt versions of the top rule" only, without reading the implementation. The tests cover:
  - the BarChart block and its new note word for word, the old clause absent, 392 characters and within 20 to 400;
  - `describeCatalog()` at 2 941 characters, and the match with `catalog.v2.json`;
  - the 48 ids with 0, 1 and 2 earlier clarifications, for the four families and six kinds;
  - every system message is its earlier length plus 19 (the lengths written in as numbers), with the new note once;
  - the per-kind bounds (77 %, chat 80 %) for every kind, family and question setting;
  - `select@2` unchanged.

  Bring `tester-prompt-diet.test.ts` and the other `tester-*` files that pin the old note, the length or the ids to the new spec. After every run, check for orphaned `cli.js serve` processes under the worktree and kill them by PID.

## 4. The lead: measurement by the eval-case-fairness baseline

- [x] 4.1 No separate run. After this change lands, the full baseline of `eval-case-fairness` (its task 4.1: 118 cases, Haiku, Sonnet and Opus, `--repeat 5`, `--execute`, `--debug-raw`) measures it. Check that the baseline's reports carry the new ids (`generate@55` … `@62`, `chat@53` … `@60`). The cost is in that baseline's estimate; this change adds none.
- [x] 4.2 Acceptance, for the owner (`eval-measurement`; design decision 4):
  - no case that was 5 of 5 on a model in its latest committed record drops below 5 of 5 on it;
  - `aw-chat-add-scrap-by-reason` rises on Haiku and Sonnet;
  - every failed run has a root cause from `--debug-raw` in the record, saying whether it traces to this clause or to `eval-case-fairness`.

  A miss caused by the new clause gets a wording fix in a follow-up change with a targeted run, not a rerun.
- [x] 4.3 In the baseline record (`docs/eval-runs/eval-case-fairness/`), add a short section for this change: `aw-chat-add-scrap-by-reason` against its earlier records, the BarChart and large-result cases against their latest records, and the root causes of their misses. Keys never go in a file.

## 5. Closing

- [x] 5.1 Through `heavy.sh`: `pnpm check`, `pnpm build`, evals `test:integration`, and the backend `api` and `chat` integration tests that pin prompt ids, on a throwaway PostgreSQL bound to 127.0.0.1. Run the full suite once on `main` after the group lands.
- [x] 5.2 Archive the change (`openspec archive catalog-top-when-asked`). Before that, check that no other open change modifies "The catalog description" of `prompt-builder`. If one landed in the meantime, rebuild the MODIFIED text on it.
- [x] 5.3 Remove the worktrees and branches of this change once merged.
