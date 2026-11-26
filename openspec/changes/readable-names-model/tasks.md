The owner approved this change on 2026-11-25 (design, "Decided by the owner"); `count-unique-wording` is on `main` (#674). Order, each part one commit on its own branch, squash merged: the Groq "before" (3.1, on `main` with `count-unique-wording`), the implementer (1), the tester (2), the measurement (3.2 to 3.5), the closing (4).

Rules for every part: no AI attribution in a commit or pull request; no real credential, test values only, never read `.env` files; no billed run by the implementer or the tester; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Prompt and ids (implementer)

- [x] 1.1 `packages/model/src/prompt.ts`, `sharedRules`: right after the assumptions line, word for word: `- Every title, label, assumption, question and "text" names a column or table in plain words ("loan date" for loaned_at), not by its key.`
- [x] 1.2 `chatSystemMessage`: `(name a widget or a column in single quotes)` becomes `(name a widget in single quotes)`. No other line changes; `select.ts` is not touched.
- [x] 1.3 The eight version tables: `generate` 91 to 98 and chat 89 to 96 in the order of `prompt-builder` "Prompt versions of readable-names-model" (the next free numbers if another change took these first; say so in the pull request). The comment over the tables names the ids no longer built.
- [x] 1.4 `packages/model/src/types.ts`: `PromptId` gains the 48 ids; every old id stays.
- [x] 1.5 Non-tester tests, smallest change, each listed in the pull request body: `prompt-lines.ts` (both templates), `prompt-texts.test.ts` (56 hashes, the measured lengths `generate` 9 284, 10 986, 10 607, 12 309 and `chat` 12 168, 13 900, 13 491, 15 223, the bounds 0.80 and 0.82), `join-prompt.test.ts`, `selection-fit-same.test.ts`, and the tests that name a moved id (`grep -rn '@71\|@75\|@83\|@85\|@87\|@88\|@89\|@90' packages/*/test` and the chat ids) across model, evals and backend.
- [x] 1.6 Chat room cut (design, decision 4): in `chatSystemMessage`, the question example line drops `A question is the whole answer and has exactly this form. ` and the words line of the question-allowed block drops `, only for a question about the dashboard or for what no data could answer`. Check `prompt-builder` "Room for the schema after readable-names-model": the three `shop` chat cases 20 271, 20 141 and 20 141 characters (at most 20 300), the least `simple`-tier spare 4 229 (at least 4 200); `tester-group-by-identifier-room.test.ts` passes unchanged. The chat lengths with a question allowed in `prompt-texts.test.ts` are 12 168, 13 900, 13 491, 15 223, and the chat hashes are recorded again.
- [x] 1.7 `docs/model.md`: the version table, the list of earlier ids, the naming rule. A `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.8 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.

## 2. Tester (black-box, from the specs only)

- [ ] 2.1 From `specs/` of this change only, without reading the implementation diff: a test for each ADDED scenario: the new line once, right after the assumptions line, in all 56 messages; the chat text line and the old phrase nowhere; no seed word; `select@3` unchanged; the eight tables; the old ids in `PromptId`; the lengths and the bounds.
- [ ] 2.2 Bring the tester files that pin a moved id, a length, a bound or the old chat phrase (`tester-prompt-diet-lines.ts`, `tester-prompt-diet.test.ts`, `tester-signal-prompt.test.ts` and the others found by grep) to the new values.

## 3. Measurement (orchestrator)

- [ ] 3.1 Groq "before", free, on `main` with `count-unique-wording` and before this change: the 15 cases and flags of design "Measurement" on `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, to `docs/eval-runs/readable-names-model/groq-<model>/before`. A run stopped by the daily limit resumes the next day, and the record says so. Blocked by the Groq quota (all 429), nothing measured; a free re-run is queued, so this stays open. Record: `docs/eval-runs/readable-names-model/README.md`.
- [ ] 3.2 Groq "after": the same on `main` with the change, to `.../groq-<model>/after`. Blocked by the Groq quota, as 3.1; stays open. Record: `docs/eval-runs/readable-names-model/README.md`.
- [ ] 3.3 Count the keys in model-written text for each run (design "Measurement"), before and after. Only a rough offline count for the Anthropic "after" exists (no "before"); stays open for the Groq re-run. Record: `docs/eval-runs/readable-names-model/README.md`.
- [x] 3.4 Anthropic, billed (approved by the owner), after the Groq "before" and "after": the same 15 cases on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`, `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 3`, `--execute`, `--debug-raw`, to `docs/eval-runs/readable-names-model/{h,s,o}`. Estimate about 2 to 2.5 USD for the three. Check the running total before each model: cap 75 USD, stop at 72. Done: 45 / 45 on all three models, 0.857 USD. Record: `docs/eval-runs/readable-names-model/README.md`.
- [x] 3.5 Acceptance (design "Measurement"): every failed run gets a root cause; a miss caused by the new line gets a wording fix (new ids) and a targeted rerun. Write `docs/eval-runs/readable-names-model/README.md`: per case and model before and after, the key counts, repairs, token sums (and USD for a billed run, with the running total), the root causes, the Groq dates. Keys and `debug-raw.jsonl` never go in a file. Done (no failed run to explain on Anthropic). Record: `docs/eval-runs/readable-names-model/README.md`.

## 4. Closing

- [ ] 4.1 The designer reads a few chat answers and widgets in the built app; a change she asks for is a delta.
- [ ] 4.2 Archive the change (`openspec archive readable-names-model`) after `count-unique-wording`; then remove the worktree and the branch of each merged pull request.
