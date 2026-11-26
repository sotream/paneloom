Implementation starts only after the owner approves this change, the bound move of design Open Questions 1 included. The work comes in this order, each part one commit on its own branch, squash merged:
1. the implementer's pull request (sections 1 to 3);
2. the tester's (section 4);
3. the lead's measurement (section 5), whose Groq "before" may run as soon as the change is approved;
4. the closing (section 6).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only.
- No billed model run by the implementer or the tester. The billed runs are the lead's (section 5).
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- The prompt pull request merges before the "after" runs, which run on `main`.

## 1. Prompt and ids (implementer)

- [x] 1.1 `packages/model/src/prompt.ts`, in `TABLE_RULES`, directly after the records line, add the identifier line of `model-prompt` "The prompt groups a table per person or item by its id", word for word (150 characters, after the measurement).
- [x] 1.2 In `JOIN_RULES`, at the end of the second line (after `group by a column of the "one" side.`), add a space and `Unmatched base rows stay as one empty group.`, word for word ("The join line says that unmatched rows stay").
- [x] 1.3 Set the eight version tables to the values of `prompt-builder` "Prompt versions of the identifier rule" (`generate` 71 to 78, chat 69 to 76). In `packages/model/src/types.ts`, `PromptId` gains the 48 ids and keeps every old one. The comments over the tables say that 55 to 62 (chat 53 to 60) are no longer built. `select.ts`, `flow.ts`, `parse.ts`, `promptLimits`, `selectionLimits` and the catalog stay unchanged.
- [x] 1.4 Record the hashes again from the new texts, with no undo and no old text rebuilt:
  - the 56 hashes of `packages/model/test/prompt-texts.test.ts`;
  - `join-prompt.test.ts`;
  - `selection-fit-same.test.ts`.

  `select.test.ts` must pass unchanged.
- [x] 1.5 Bring the tests that pin a system text, a system-message length, a size bound (77 % or 80 %) or a prompt id of a prompt built now to the new values, with the smallest change, and list each one in the pull request body:
  - `packages/model/test/prompt-lines.ts`: the two template line lists gain the identifier line and the longer join line;
  - `packages/model/test`: `prompt.test.ts`, `clarify-prompt.test.ts`, `chat.test.ts`, `generate.test.ts`, `selection-flow.test.ts`, `prompt-texts.test.ts`, `signal-prompt.test.ts`, `step-two-fit.test.ts`;
  - `packages/evals/test`: `compare.test.ts`, `run-evals.test.ts`, `set.test.ts`, `debug-raw.test.ts`;
  - `packages/backend/test`: `api.integration.test.ts`, `chat.integration.test.ts`.

  Ids read from committed reports stay. The `tester-*` files are the tester's (section 4), except where a test fails only on an id, a length or a bound. In that case, change the literal and name it in the body.
- [x] 1.6 Paste into the pull request body the 56 system-message lengths against the new bounds (78 %, chat 81 %), with the tightest margins. Expected: `generate` relations 10 855 against 10 856; chat scoped plain 11 977 against 12 032. Also paste the largest `shop` chat prompt (at most 20 300) and the smallest `simple`-tier spare (at least 4 200).

## 2. Cases (implementer)

- [x] 2.1 For each case of `eval-harness` "Cases accept the id beside the name", add the id reading:
  - wrap a top-level `result_values` in `any_of` with its existing form kept as the first alternative;
  - add the `[id, name, value]` rows as a `DataTable` `result_values` with `anyColumnOrder`;
  - add the empty group as `[null, null, value]` where the existing reading has `[null, value]`, with and without it.
- [x] 2.2 For each new check, add one hand-written `SELECT` to `cases/<id>.sql`, in check order (depth-first through `any_of`), that gives the ids. It must not be the compiled scripted query.
- [x] 2.3 For each new alternative, add a known answer to `scripted/<id>.alternatives.json`: a `DataTable` grouped by the id and the name. For `aw-top-vendors-by-spend`, also add a wrong answer to `scripted/<id>.wrong.json`: the same table with the id of another vendor on one row. The scripted files themselves do not change, and the hash guards keep their hashes.
- [x] 2.4 Run `lintCases`, `checkKnownAnswers` and `checkExpectedSql` (evals `test:integration`, with a throwaway PostgreSQL bound to 127.0.0.1, and the AdventureWorks config). They must report no finding, with the allowlist unchanged. The offline eval run (`paneloom-eval run`, scripted) passes every case.

## 3. Docs (implementer)

- [x] 3.1 `docs/model.md`:
  - "Prompt versions": the eight tables with the new ids, and the new bounds (78 %, chat 81 %) with the reason;
  - a short note "Wording of `generate@71` … `chat@76`": why a table per person or item groups by its id; why charts are left out; the empty-group sentence; +143 and +45 characters.

  `CHANGELOG.md` (Changed): a table per person or item is grouped by its id with the name beside it; the join line says that unmatched rows stay as an empty group; new prompt ids.

## 4. Tester (black-box, from the specs only)

- [x] 4.1 The tester writes black-box tests from the specs only, without reading the implementation: (Ticked at archive: tester #645.)
  - `model-prompt` "The prompt groups a table per person or item by its id" and "The join line says that unmatched rows stay" (ADDED);
  - `model-prompt` "The shortened system text" (MODIFIED);
  - `prompt-builder` "Prompt versions of the identifier rule" and "Size bounds after the identifier rule";
  - `eval-harness` "Cases accept the id beside the name".

  The tests cover:
  - the identifier line word for word, once, directly after the records line, in every kind, family and question setting;
  - the empty-group sentence once, at the end of the second join line, in the relation families only;
  - the word lists of "General, not tailored";
  - every system message is its earlier length plus 151, and plus 45 more in the relation families, with the lengths written in as numbers;
  - the 48 ids with 0, 1 and 2 earlier clarifications, for the four families and six kinds;
  - the bounds (78 %, chat 81 %) for every kind, family and question setting, and the measured lengths of "Within the new size bounds";
  - `describeCatalog()` and `select@2` unchanged;
  - for the eight cases, the id reading present, and a table with a wrong id failing (execute mode on the seeds).
- [x] 4.2 Bring `tester-prompt-diet.test.ts`, `tester-prompt-diet-lines.ts` and the other `tester-*` files that pin the old texts, lengths, bounds or ids to the new spec. After every run, check for orphaned `cli.js serve` processes under the worktree and kill them by PID. (Ticked at archive: tester #645, #648.)

## 5. The lead: measurement (billed)

- [ ] 5.1 Groq "before", free, on `main` before the prompt pull request merges (ids `generate@55` … `@62`, `chat@53` … `@60`):
  - the 26 cases of design decision 7, on `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` and `openai/gpt-oss-120b`;
  - `--provider openai-compatible`, `MODEL_ALLOW_REMOTE=true`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`, `OPENAI_COMPAT_MIN_INTERVAL` as in `docs/eval-runs/2026-11-21-models`;
  - the AdventureWorks cases through `scripts/adventureworks.mjs`.

  Output goes to `docs/eval-runs/group-by-identifier/groq-<model>/before`. A run stopped by a daily limit resumes the next day with the cases it did not finish. The record says so; repeats are never cut silently.
- [x] 5.2 After the prompt pull request is on `main`, the Anthropic run of the same 26 cases on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`: (Ticked at archive: `docs/eval-runs/group-by-identifier` (#659).)
  - `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`;
  - output to `docs/eval-runs/group-by-identifier/{h,s,o}`.

  The "before" is the full baseline at `4002806c`; it is not run again. Estimate about 5.2 USD (Haiku 0.11, Sonnet 1.51, Opus 3.12, plus 10 %). With 43.84 USD of the 55 USD cap spent, check the running total before Opus. If Opus would take it past the 52 USD stop, do not start it.
- [ ] 5.3 Groq "after": the same as 5.1, on `main` with the change, to `.../groq-<model>/after`.
- [x] 5.4 Acceptance, for the owner (design decision 7): (Ticked at archive: the owner accepted the change with two residual misses (`docs/eval-runs/group-by-identifier/README.md`); item 3 (Groq) waits with 5.1 and 5.3.)
  1. `shop-customer-order-totals` at least 4 of 5 on each Anthropic model;
  2. no case at 5 of 5 on a model in the baseline drops below 5 of 5 on it;
  3. on each Groq model, no case drops by more than one run, and `shop-customer-order-totals` does not drop;
  4. every failed run, Anthropic and Groq, has a root cause from `--debug-raw` in the record, saying whether it traces to the identifier line, the empty-group sentence or a known earlier miss;
  5. `paneloom-eval compare --min-repeat 5 --require-gain --current` of the Haiku run against the baseline's 26 cases passes.

  A miss caused by the new text gets a wording fix and a new targeted run, not a rerun.
- [x] 5.5 Write `docs/eval-runs/group-by-identifier/README.md`:
  - per case and model, before and after;
  - the token sums and USD per run, and the running total of the cap;
  - the root causes;
  - the Groq rows with their dates and any resumed run;
  - whether an answer still says that unmatched rows are left out.

  Keys and `debug-raw.jsonl` never go in a file.

## 6. Closing

- [x] 6.1 Through `heavy.sh`: `pnpm check`, `pnpm build`, evals `test:integration`, and the backend `api` and `chat` integration tests that pin prompt ids, on a throwaway PostgreSQL bound to 127.0.0.1. Run the full suite once on `main` after the group lands. (Ticked at archive: #646, #647 (check, build, evals `test:integration`, backend `api` and `chat` integration on a throwaway PostgreSQL).)
- [x] 6.2 Archive the change (`openspec archive group-by-identifier`) only after `catalog-top-when-asked` and `eval-case-fairness` are archived. Before that, check that no other open change modifies "The shortened system text" of `model-prompt`. If one landed in the meantime, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request; 5.1 and 5.3 (free Groq runs) stay open and pending.)
- [x] 6.3 Remove the worktrees and branches of this change once merged. (Ticked at archive: done at archive.)
