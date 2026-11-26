Implementation starts only after the owner approves this change. Order, each part one commit on its own branch, squash merged: the implementer (1), the tester (2), the measurement (3), the closing (4).

Rules for every part: no AI attribution in a commit or pull request; no real credential, test values only, never read `.env` files; no billed run by the implementer or the tester; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Prompt, ids and the chat reading (implementer)

- [x] 1.1 `packages/model/src/prompt.ts`, `systemMessage`, the filter-only line of the question-allowed block, word for word: `build that and follow the Filter rule above` becomes `build that with no question and follow the Filter rule above`. The chat filter-only line in `chatSystemMessage` is not touched.
- [x] 1.2 `chatSystemMessage`, the words line of the question-allowed block, word for word: `- Words: { "outcome": "message", "text": <string, at most 400 characters> }. Say plainly what you cannot do.` becomes `- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only in case (3). Say plainly what you cannot do.`. No other line changes; `select.ts` is not touched.
- [x] 1.3 Version tables: `clarifyPromptVersions` 99 / chat 97, `clarifyJoinPromptVersions` 100 / 98, `clarifySignalPromptVersions` 101 / 99, `clarifySignalJoinPromptVersions` 102 / 100 (the next free numbers if another change took these; say so in the pull request). The four others stay. The comment over the tables says `generate@95` to `@98` and `chat@93` to `@96` are no longer built. `packages/model/src/types.ts`: `PromptId` gains the 24 ids; every old id stays.
- [x] 1.4 The chat turn reads `{"outcome":"clarification","clarification":{…}}` (exactly these two keys) as the plain clarification (`output-parsing` "A chat question that carries its outcome"). Put it where the chat answer is read (`chat` and `chat-repair` only, unscoped and scoped). `parseModelOutput` for generate and edit is unchanged. Unit tests for each scenario.
- [x] 1.5 Non-tester tests, smallest change, each listed in the pull request body:
  - `prompt-lines.ts` (both templates);
  - `prompt-texts.test.ts`: the 28 prior-0 rows rehashed, the 28 prior-2 rows unchanged; measured lengths `generate` 9 301, 11 003, 10 624, 12 326 and `chat` 12 186, 13 918, 13 509, 15 241; bounds 0.80 and 0.82 unchanged;
  - `join-prompt.test.ts`, `selection-fit-same.test.ts`;
  - `prompt-room.test.ts`: the bound stays 20 300 / 4 200 and passes with 20 289 / 4 211;
  - the tests that name a moved id (`grep -rn '@95\|@96\|@97\|@98\|chat@93\|chat@94\|chat@95\|chat@96' packages/*/test`) across model, evals and backend.
- [x] 1.6 `docs/model.md`: the version table, the list of earlier ids, the two phrases, the chat reading. A `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.7 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: run on main at 0ef1a641 with all six changes: `pnpm check`, `pnpm build`, evals `test:integration` 93/93 on a throwaway PostgreSQL bound to 127.0.0.1 (removed); no orphan `cli.js serve`.)

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff: a test for each MODIFIED and ADDED scenario, covering: (Ticked at archive: tester #699.)
  - the two phrases in their messages only;
  - the chat filter-only line unchanged;
  - the eight tables and the old ids in `PromptId`;
  - the lengths, bounds and room;
  - the wrapped chat question (valid, invalid shape, a third key, another outcome, no question allowed, generate not reading it), with fixtures written in the test.
- [x] 2.2 Bring the tester files that pin a moved id, a length or the old words line (`tester-prompt-diet-lines.ts`, `tester-prompt-diet.test.ts`, `tester-group-by-identifier-room.test.ts` and the others found by grep) to the new values. (Ticked at archive: tester #699.)

## 3. Measurement (orchestrator)

- [x] 3.1 Anthropic, billed (approved by the owner), after the implementer's pull request is on `main`: design "Measurement", Sonnet set then Haiku set, `--repeat 5`, static, to `docs/eval-runs/full-run-prompt-fixes/{s,h}`. Check the running total before each model: 80.484 USD spent, cap 95, stop at 92. Done: Sonnet 14 / 15, Haiku 29 / 30; the full run 2 at `a63cdccc` is in the record too. Record: `docs/eval-runs/full-run-prompt-fixes/README.md`.
- [ ] 3.2 Groq, free, later: the nine cases on the three Groq models, to `docs/eval-runs/full-run-prompt-fixes/groq-<model>`. A run stopped by the daily limit resumes the next day, and the record says so. Not run; a free Groq run is queued, so this stays open. Record: `docs/eval-runs/full-run-prompt-fixes/README.md`. (Open at archive: the free Groq run is pending; the change is archived with this task open.)
- [x] 3.3 Acceptance (design "Measurement"): every failed run gets a root cause; a miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget. Done. Record: `docs/eval-runs/full-run-prompt-fixes/README.md`.
- [x] 3.4 Write `docs/eval-runs/full-run-prompt-fixes/README.md`: covering Done. Record: `docs/eval-runs/full-run-prompt-fixes/README.md`.
  - per case and model;
  - the wrapped answers read as questions (counted from `debug-raw.jsonl`);
  - repairs;
  - token sums, and USD with the running total;
  - the root causes and the Groq dates.

  Keys and `debug-raw.jsonl` never go in a file.

## 4. Closing

- [x] 4.1 Archive the change (`openspec archive full-run-prompt-fixes`) after `readable-names-model`, whose ADDED "The chat rules are cut for room" this change modifies. Before that, check that no other change has modified the two requirements; if one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request of the 25–26 November prompt changes; 3.2 (free Groq) stays open.)
- [x] 4.2 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
