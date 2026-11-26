Implementation starts only after the owner approves this change. The parts come in this order, each one commit on its own branch, squash merged:

1. the implementer;
2. the tester;
3. the measurement;
4. the closing.

Rules for every part:
- no AI attribution in a commit or pull request;
- no real credential, test values only, never read `.env` or key files;
- no billed run by the implementer or the tester;
- prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Prompt and ids (implementer)

- [x] 1.1 `packages/model/src/prompt.ts`, word for word:
  - `systemMessage`: `"widgets": [ { "id", "component", "props", "query", "layout", "confidence" } ] }.` becomes `"widgets": [ { "id", "component", "props", "query", "layout", "confidence", "assumptions" } ] }.`
  - `chatSystemMessage`, scoped: `"widget": { "id", "component", "props", "query", "layout", "confidence" } }, the replacement widget.` becomes `"widget": { "id", "component", "props", "query", "layout", "confidence", "assumptions" } }, the replacement widget.`
  - `chatSystemMessage`, unscoped: `"widgets": [ { "id", "component", "props", "query", "layout", "confidence" }, ... ] }.` becomes `"widgets": [ { "id", "component", "props", "query", "layout", "confidence", "assumptions" }, ... ] }.`
- [x] 1.2 `sharedRules`, the assumptions line: `what is excluded; no number from the data` becomes `what is excluded, a Filter asked for but not built; no number from the data`. This covers both the `Every widget except a Filter` and the `The replacement widget` forms.
- [x] 1.3 `chatSystemMessage`, question-allowed block, word for word:
  - `reply instead with { "clarification": { "question": <string>, "options": [<2 or 3 strings>] } } and nothing else.` becomes `reply instead with { "outcome": "clarification", "clarification": { "question": <string>, "options": [<2 or 3 strings>] } } and nothing else.`
  - in the decision line, `does not have): reply with a question.` becomes `does not have): reply with a clarification.`
  - The example line, the words line and both filter-only lines are not touched; `select.ts` is not touched.
- [x] 1.4 Version tables:
  - `promptVersions` 103 / chat 101, `joinPromptVersions` 104 / 102, `signalPromptVersions` 105 / 103, `signalJoinPromptVersions` 106 / 104;
  - `clarifyPromptVersions` 107 / 105, `clarifyJoinPromptVersions` 108 / 106, `clarifySignalPromptVersions` 109 / 107, `clarifySignalJoinPromptVersions` 110 / 108;
  - if another change took these, use the next free numbers and say so in the pull request;
  - the comment over the tables names the moved ids, which are no longer built;
  - `packages/model/src/types.ts`: `PromptId` gains the 48 ids; every old id stays.
- [x] 1.5 Non-tester tests, smallest change, each listed in the pull request body:
  - `prompt-lines.ts` (both templates);
  - `prompt-texts.test.ts`:
    - all 56 rows rehashed;
    - measured lengths `generate` 9 350, 11 052, 10 673, 12 375 and `chat` 12 268, 14 000, 13 591, 15 323;
    - bounds 0.80 and 0.82 unchanged;
  - `join-prompt.test.ts`, `selection-fit-same.test.ts`;
  - `prompt-room.test.ts`: the bound moves to 20 500 / 4 000 and passes with 20 371 / 4 129;
  - the tests that name a moved id (`grep -rn '@9[1-4]\|@99\|@10[0-2]\|chat@89\|chat@9[0-2]\|chat@97\|chat@98' packages/*/test`) across model, evals and backend;
  - the tests that pin one of the old lines.
- [x] 1.6 `docs/model.md`: the version table, the list of earlier ids, the three key lists, the assumptions line, the two chat lines and the room bounds. A `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.7 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started. Check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: run on main at 0ef1a641 with all six changes: `pnpm check`, `pnpm build`, evals `test:integration` 93/93 on a throwaway PostgreSQL bound to 127.0.0.1 (removed); no orphan `cli.js serve`.)

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff, a test for each ADDED and MODIFIED scenario: (Ticked at archive: tester #705, #706.)
  - the three key lists, and `edit` unchanged;
  - the assumptions line in both forms;
  - the clarification line, the decision line, the examples in the plain form, generate and edit unchanged;
  - the eight tables and the old ids in `PromptId`;
  - the lengths per kind, the bounds and the room;
  - the form the prompt shows, read as the plain form, with fixtures written in the test.
- [x] 2.2 Bring the tester files that pin a moved id, a length, an old line or the room bound to the new values: `tester-prompt-diet-lines.ts`, `tester-prompt-diet.test.ts`, `tester-group-by-identifier-room.test.ts`, `tester-full-run-prompt-fixes.test.ts`, and the others found by grep. (Ticked at archive: tester #705, #706.)

## 3. Measurement (orchestrator)

- [x] 3.1 Anthropic, billed (approved by the owner), after the implementer's pull request is on `main`: design "Measurement" step 1, the four targeted sets, to `docs/eval-runs/full-run2-prompt-fixes/targeted-{h,s}`. Budget: 86.538 USD spent, cap 105, stop at 102. Check the running total before each set. Done; Sonnet `crm-filter-by-lead-name` 0 / 10, the rest met. Record: `docs/eval-runs/full-run2-prompt-fixes/README.md`.
- [x] 3.2 Design "Measurement" step 2: the full Haiku and Sonnet run, all tiers including AdventureWorks, `--repeat 5`, execute, to `docs/eval-runs/full-run2-prompt-fixes/full-{h,s}-{s,n,aw}`. Check the total before each model. Done: Haiku 579 / 580, Sonnet 569 / 580. Record: `docs/eval-runs/full-run2-prompt-fixes/README.md`.
- [ ] 3.3 Groq, free, later: step 3, to `docs/eval-runs/full-run2-prompt-fixes/groq-<model>`. A run stopped by the daily limit resumes the next day, and the record says so. Not run; a free Groq run is queued, so this stays open. Record: `docs/eval-runs/full-run2-prompt-fixes/README.md`. (Open at archive: the free Groq run is pending; the change is archived with this task open.)
- [x] 3.4 Acceptance (design "Measurement"): every failed run gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget. Done. Record: `docs/eval-runs/full-run2-prompt-fixes/README.md`.
- [x] 3.5 Write `docs/eval-runs/full-run2-prompt-fixes/README.md`. Keys and `debug-raw.jsonl` never go in a file. It covers: Done. Record: `docs/eval-runs/full-run2-prompt-fixes/README.md`.
  - results per case and model;
  - first-attempt `assumptions` inside `props` and the repairs, against 103 / 473 and 104;
  - the wrapped and plain chat questions, counted from `debug-raw.jsonl`;
  - token sums, and USD with the running total;
  - the root causes and the Groq dates.

## 4. Closing

- [x] 4.1 Archive the change (`openspec archive full-run2-prompt-fixes`) after `full-run-prompt-fixes`, whose ADDED "A chat question that carries its outcome" this change modifies. Before that, check that no other change has modified that requirement; if one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request of the 25–26 November prompt changes; 3.3 (free Groq) stays open.)
- [x] 4.2 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
