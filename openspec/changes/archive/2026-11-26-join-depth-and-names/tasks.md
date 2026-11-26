Implementation starts only after the owner approves this change, and after `group-by-identifier` is archived or its MODIFIED "The shortened system text" is unchanged on `main`. The work comes in this order, each part one commit on its own branch, squash merged:
1. the implementer's pull request (sections 1 and 2);
2. the tester's (section 3);
3. the orchestrator's measurement (section 4). The Groq "before" may run as soon as the change is approved;
4. the closing (section 5).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run by the implementer or the tester. The billed runs are the orchestrator's (section 4).
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Do not touch the provider-error or `--debug-raw` code; that is `eval-report-honesty`.

## 1. Prompt and ids (implementer, Haiku with this list)

- [x] 1.1 `packages/model/src/prompt.ts`, `JOIN_RULES`, three replacements, word for word (`model-prompt` "The shortened system text"):
  - line 2: `group by a column of the "one" side.` becomes `group by a column of the "one" side, joined even when it is the base table (members per referrer).` The sentence `Unmatched base rows stay as one empty group.` stays after it;
  - line 3: `(a chain) to a table that the base or a joined table holds a key to, by the relations;` becomes `(a chain of at most 3 joins from the base) to a table it holds a key to;`;
  - line 4: `"as" (lowercase letters, digits and "_", starting with a letter) is needed` becomes `"as" (an alias) is needed`.

  No other line changes.
- [x] 1.2 Set the four relation tables to `generate` 79, 80, 81, 82 and chat 77, 78, 79, 80 (`prompt-builder` "Prompt versions of join depth and names"). The four others stay. Update the comments over the tables: `generate@72`, `@74`, `@76`, `@78` and `chat@70`, `@72`, `@74`, `@76` are no longer built.
- [x] 1.3 `packages/model/src/select.ts`: directly after the line `Reply with exactly one JSON value and nothing else: no prose, no markdown, no code fences.`, add `Check every name against the catalog before you answer, and answer once: never a second, corrected JSON value after the first.`. Set the id to `select@3` and `selectionPromptVersions` to `{ select: 3 }`, and update the doc comment.
- [x] 1.4 `packages/model/src/types.ts`: `PromptId` gains `generate@79` to `@82`, `repair`, `edit` and `edit-repair` `@79` to `@82`, `chat@77` to `@80`, `chat-repair@77` to `@80`, and `select@3`. The selection id type gains `select@3`. Every old id stays.
- [x] 1.5 Tests that pin a text, a length, a hash or an id, with the smallest change, each listed in the pull request body:
  - `packages/model/test/prompt-lines.ts`: the three join lines;
  - `prompt-texts.test.ts`: the 28 relation-family hashes are recorded again, and the 28 others are unchanged. The measured lengths are `generate` 9 146, 10 854, 10 470, 12 178 and `chat` 12 174, 13 912, 13 498, 15 236;
  - `join-prompt.test.ts` and `selection-fit-same.test.ts` are recorded again;
  - `select.test.ts`: `select@3` without the new line equals the `select@2` hash pinned from `main` at `6752d0e2`, and without both lines the recorded `select@1`;
  - the other tests that name a moved id or `select@2` for a prompt built now (`grep -rn 'select@2\|@72\|@74\|@76\|@78\|chat@70' packages/*/test`), across model, evals and backend.
- [x] 1.6 A test that the chain line's number is `MAX_JOIN_DEPTH` from `@paneloom/catalog` (`model-prompt` scenario "The limit is the code's").
- [x] 1.7 `docs/model.md`: the depth line (about line 229) says that the prompt now states the limit and that `failed` no longer passes. Add a `CHANGELOG.md` entry.

- [x] 1.8 (amendment) `JOIN_RULES`, the column line, word for word (`model-prompt` "The shortened system text"): `- A column of a joined table carries "table": the name of the join, in a measure, a dimension or a filter; a column of the base has none. ...` becomes `- Any column of a joined table, its id too, carries "table": the name of the join, also in a filter; a column of the base has none. ...` (-6 characters). (Ticked at archive: #657.)
- [x] 1.9 (amendment) The four relation tables move again: `generate` 83, 84, 85, 86 and chat 81, 82, 83, 84 (`prompt-builder`); `PromptId` gains them and keeps `generate@79` to `@82` and `chat@77` to `@80`. Update the comments, `docs/model.md` (version table), `CHANGELOG.md` and the pinned non-tester tests (ids, hashes, lengths). (Ticked at archive: #657.)

## 2. Cases (implementer)

- [x] 2.1 `packages/evals/cases/aw-units-by-category-too-deep.json`:
  - the first `any_of` branch becomes `[{ "type": "status", "equals": "clarification" }]`;
  - `rule.gap` is removed, and `rule.quote` and `rule.names` stay;
  - the title loses "fail, ".
- [x] 2.2 Remove the allowlist entry `aw-units-by-category-too-deep no-failed` from `packages/evals/test/case-lints.test.ts`, and update the lists in that file, in `case-rules.test.ts` and in `tester-case-fairness-guards.test.ts` (the `gap` list loses the case).
- [x] 2.3 `packages/evals/test/run-evals.test.ts` "provider failures are results": remove the `failureOk` exception, so every case fails. Touch nothing else in that test (`eval-report-honesty`).
- [x] 2.4 `packages/evals/scripted/aw-units-by-category-too-deep.wrong.json` gains "four joins to category": `{"tables":["salesorderdetail","productcategory"]}`, then a dashboard that joins `specialofferproduct`, `product`, `productsubcategory` and `productcategory` from `salesorderdetail`. `packages/evals/scripted/shop-headcount-per-manager.wrong.json` (new, or extended) gains "by manager id, no name": a `BarChart` of `count` by `employees.manager_id` with no join. Both must fail (`eval-harness` "Wrong answers of join depth and names").
- [x] 2.5 `pnpm check`, `pnpm build`, and evals `test:integration` and `test:aw`, through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: #656.)

## 3. Tester (black-box, from the specs only)

- [x] 3.1 From `specs/` of this change only, without reading the implementation diff: tests for each ADDED and MODIFIED scenario. They cover: (Ticked at archive: tester #653.)
  - the three join lines word for word, only in the relation families;
  - the depth number against `MAX_JOIN_DEPTH`;
  - the alias definition still in the query line;
  - the ids of all eight tables and `select@3`;
  - the old ids in `PromptId`;
  - the lengths and bounds;
  - the selection line, directly after the output-contract line;
  - `aw-units-by-category-too-deep` accepting no `failed`;
  - the two wrong answers failing;
  - the allowlist of two.
- [x] 3.2 Bring the tester files that pin a moved id, a relation-family length or `select@2` (`tester-prompt-diet*.ts`, `tester-group-by-identifier-prompt.test.ts`, `tester-select-prompt.test.ts`, `tester-case-fairness-guards.test.ts` and the others found by grep) to the new values. (Ticked at archive: tester #653.)

- [x] 3.3 (amendment) Bring the tester files that pin the old column line, `@79` to `@82` / `chat@77` to `@80` as built ids, or the relation-family lengths to the new values. (Ticked at archive: tester #658.)

## 4. Measurement (orchestrator, billed)

- [ ] 4.1 Groq "before", free, on a worktree at `6752d0e2`:
  - the 24 cases of design 7, on `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` and `openai/gpt-oss-120b`;
  - `--provider openai-compatible`, `MODEL_ALLOW_REMOTE=true`, `GENERATE_ATTEMPTS=1`, `--repeat 2` (or what the owner chose in design Open Questions 1), `--execute`, `--debug-raw`, `OPENAI_COMPAT_MIN_INTERVAL` as in `2026-11-21-models`;
  - output to `docs/eval-runs/join-depth-and-names/groq-<model>/before`.

  A run stopped by the daily limit resumes the next day, and the record says so.
- [x] 4.2 After the implementer's pull request is on `main`: Anthropic, the 24 cases on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`: (Ticked at archive: `docs/eval-runs/join-depth-and-names` run1 (#659).)
  - `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`;
  - the `aw-*` cases through `scripts/adventureworks.mjs`;
  - output to `docs/eval-runs/join-depth-and-names/{h,s,o}`.

  Estimate 6.04 USD (Haiku 0.13, Sonnet 2.08, Opus 3.83). Check the running total of the owner's 10 USD before Opus.
- [ ] 4.3 Groq "after": the same as 4.1, on `main` with the change, to `.../groq-<model>/after`.
- [x] 4.4 Acceptance, for the owner (design 7): (Ticked at archive: items 1 to 4 and 6 met (`docs/eval-runs/join-depth-and-names/README.md`); item 5 (Groq) waits with 4.1 and 4.3.)
  1. `aw-units-by-category-too-deep` 5/5 on each Anthropic model, with no `join_limit` attempt;
  2. `shop-headcount-per-manager` 5/5 on each;
  3. `aw-avg-list-price-by-product-line` 5/5 on Haiku, and no `multiple_json` selection answer;
  4. no drop below 5/5 against the latest record;
  5. Groq drops at most one run, and no target drops;
  6. every failed run has a root cause.

  A miss caused by new text gets a wording fix (a new id) and a new targeted run of the affected cases, within the remaining budget.
- [x] 4.5 Write `docs/eval-runs/join-depth-and-names/README.md`. It holds:
  - per case and model, the run before and after;
  - the attempts of `aw-units-by-category-too-deep`;
  - the token sums and USD per run, and the running total;
  - the root causes;
  - the Groq rows with dates and any resumed run.

  Keys and `debug-raw.jsonl` never go in a file.

- [x] 4.4a (amendment rerun, orchestrator) After the amendment is on `main`: Haiku on all 24 cases of design 7; Sonnet and Opus on `shop-top-customers-table`, `shop-customer-order-totals`, `shop-headcount-per-manager`, `shop-eu-revenue-filter`, `shop-segment-category-matrix`, `aw-top-vendors-by-spend`, `aw-headcount-by-department` and `erp-spend-by-supplier-country`; `--repeat 5`, `--execute`, `GENERATE_ATTEMPTS=1`, `--debug-raw`; about 1.6 USD. Acceptance: `shop-top-customers-table` groups by `customers.id` (with `table`) on every model, and no drop below the run before the amendment. (Ticked at archive: `docs/eval-runs/join-depth-and-names` run2 (#659).)

## 5. Closing

- [x] 5.1 Tick `eval-case-fairness` task 5.2 as done here (the archived change keeps its text, and this record says so). (Ticked at archive: `eval-case-fairness` (archived) keeps its text; this record says its task 5.2 is done.)
- [x] 5.2 Archive the change (`openspec archive join-depth-and-names`) after `group-by-identifier`. Before that, check that no other change has modified "The shortened system text" or "The table selection prompt". If one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request; 4.1 and 4.3 (free Groq runs) stay open and pending.)
- [x] 5.3 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
