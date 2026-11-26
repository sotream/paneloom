Implementation starts only after the owner approves this change. Order, each part one commit on its own branch, squash merged: the Groq "before" (3.1, may run once approved), the implementer (1), the tester (2), the measurement (3.2 to 3.5), the closing (4).

Rules for every part: no AI attribution in a commit or pull request; no real credential, test values only, never read `.env` files; no billed run by the implementer or the tester; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Prompt and ids (implementer)

- [x] 1.1 `packages/model/src/prompt.ts`, `SIGNAL_RULES`, first line, word for word: `with "unique" count rows, not count_distinct.` becomes `with "unique" use count, not count_distinct.` No other line changes.
- [x] 1.2 `signalPromptVersions` 87 / chat 85, `signalJoinPromptVersions` 88 / 86, `clarifySignalPromptVersions` 89 / 87, `clarifySignalJoinPromptVersions` 90 / 88 (`repair`, `edit`, `edit-repair` the generate number, `chat-repair` the chat number). The four others stay. Update the comment over the tables: `generate@73`, `@77`, `@84`, `@86` and `chat@71`, `@75`, `@82`, `@84` are no longer built.
- [x] 1.3 `packages/model/src/types.ts`: `PromptId` gains `generate`, `repair`, `edit`, `edit-repair` `@87` to `@90` and `chat`, `chat-repair` `@85` to `@88`. Every old id stays.
- [x] 1.4 Non-tester tests that pin the line, a length, a hash or an id, smallest change, each listed in the pull request body:
  - `packages/model/test/prompt-lines.ts`: the `[S]` line in both templates;
  - `prompt-texts.test.ts`: the 28 data-check rows rehashed, the 28 others unchanged; measured lengths `generate` 9 146, 10 848, 10 469, 12 171 and `chat` 12 174, 13 906, 13 497, 15 229;
  - other tests that name a moved id for a prompt built now (`grep -rn '@73\|@77\|@84\|@86\|chat@71\|chat@75\|chat@82' packages/*/test`), across model, evals and backend.
- [x] 1.5 `docs/model.md`: the version table (data checks and both rows) and the list of earlier ids. A `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.6 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: run on main at 0ef1a641 with all six changes: `pnpm check`, `pnpm build`, evals `test:integration` 93/93 on a throwaway PostgreSQL bound to 127.0.0.1 (removed); no orphan `cli.js serve`.)

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff: tests for each ADDED and MODIFIED scenario: the new phrase once and `count rows` nowhere, only in the data-check families; the ids of all eight tables; the old ids in `PromptId`; the lengths and bounds; the 28 unchanged messages. (Ticked at archive: tester #673.)
- [x] 2.2 Bring the tester files that pin the old phrase, a moved id or a data-check length (`tester-prompt-diet-lines.ts`, `tester-signal-prompt.test.ts` and the others found by grep) to the new values. (Ticked at archive: tester #673.)

## 3. Measurement (orchestrator)

- [ ] 3.1 Groq "before", free, on `main` before the implementer's pull request: `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` on the 10 cases of design "Measurement", `--repeat 3`, `--execute`, `--debug-raw`, `GENERATE_ATTEMPTS=1`, to `docs/eval-runs/count-unique-wording/groq-<model>/before`. A run stopped by the daily limit resumes the next day, and the record says so. Run 25 November, partial: 429 and 400 errors hide part of the runs; a free Groq re-run is queued, so this stays open. Record: `docs/eval-runs/count-unique-wording/README.md`. (Open at archive: the free Groq run is pending; the change is archived with this task open.)
- [ ] 3.2 Groq "after": the same on `main` with the change, to `.../groq-<model>/after`. Run 25 November, partial, as 3.1; stays open until the re-run. Record: `docs/eval-runs/count-unique-wording/README.md`. (Open at archive: the free Groq run is pending; the change is archived with this task open.)
- [x] 3.3 Anthropic, billed, after the implementer's pull request is on `main`: the 24 cases of `join-depth-and-names` design 7 plus the 3 crm count cases of design "Measurement" (`crm-total-leads`, `crm-leads-per-month`, `crm-funnel-by-stage`; owner decision, 27 cases) on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`, `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`, `aw-*` through `scripts/adventureworks.mjs`, to `docs/eval-runs/count-unique-wording/{h,s,o}`. Estimate about 5.5 USD. Check the running total before each model: cap 75 USD, stop at 72, 57.67 spent before this change. Done: 135 / 135 on all three models, 5.901 USD. Record: `docs/eval-runs/count-unique-wording/README.md`.
- [x] 3.4 Acceptance (design "Measurement"): every failed run, Groq and Anthropic, gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget. Done for the runs that finished (Groq root causes in the record). Record: `docs/eval-runs/count-unique-wording/README.md`.
- [x] 3.5 Write `docs/eval-runs/count-unique-wording/README.md`: per case and model before and after, the `count_distinct`-on-unique answers counted, token sums and USD per run and the running total, the root causes, the Groq dates and any resumed run. Keys and `debug-raw.jsonl` never go in a file. Done. Record: `docs/eval-runs/count-unique-wording/README.md`.

## 4. Closing

- [x] 4.1 Archive the change (`openspec archive count-unique-wording`) after `group-by-identifier` and `join-depth-and-names`. Before that, check that no other change has modified "The shortened system text"; if one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request of the 25–26 November prompt changes; 3.1 and 3.2 (free Groq) stay open.)
- [x] 4.2 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
