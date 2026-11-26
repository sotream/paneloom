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

- [x] 1.1 `packages/model/src/prompt.ts`, `systemMessage`, question-allowed block: replace the generate filter-only line with the `generate` line of `model-prompt` "The prompt says when not to build a Filter", word for word (645 characters). The chat filter-only line, the assumptions line, the forecast line, the clarification line and the ASK lines are not touched.
- [x] 1.2 Version tables:
  - `clarifyPromptVersions`, `clarifyJoinPromptVersions`, `clarifySignalPromptVersions` and `clarifySignalJoinPromptVersions`: `generate`, `repair`, `edit` and `edit-repair` become 119, 120, 121 and 122; `chat` and `chat-repair` stay 113, 114, 115 and 116;
  - the four other tables stay;
  - if another change took these numbers, use the next free ones and say so in the pull request;
  - the comment over the tables says that `generate`, `repair`, `edit` and `edit-repair` `@115` to `@118` are no longer built;
  - `packages/model/src/types.ts`: `PromptId` gains the 16 ids; every old id stays.
- [x] 1.3 Non-tester tests, smallest change, each listed in the pull request body:
  - `prompt-lines.ts` (template G and the filter-only line);
  - `prompt-texts.test.ts`:
    - the 16 rows of the four `generate` kinds with 0 earlier clarifications rehashed, and the 40 others unchanged;
    - measured lengths `generate` 9 549, 11 251, 10 872, 12 574; `chat` unchanged at 12 278, 14 010, 13 601, 15 333;
    - the bounds stay 0.82;
  - `join-prompt.test.ts`, `selection-fit-same.test.ts`;
  - `prompt-room.test.ts`: unchanged, 20 381 / 4 119;
  - the tests that name a moved id (`grep -rn 'generate@11[5-8]\|repair@11[5-8]\|edit@11[5-8]' packages/*/test`) across model, evals and backend;
  - the tests that pin the old line or `is built with no question`.
- [x] 1.4 `docs/model.md`: the version table, the list of earlier ids, the filter-only line and the margins. A `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.5 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started. Check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: run on main at 0ef1a641 with all six changes: `pnpm check`, `pnpm build`, evals `test:integration` 93/93 on a throwaway PostgreSQL bound to 127.0.0.1 (removed); no orphan `cli.js serve`.)

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff, a test for each MODIFIED and ADDED scenario: (Ticked at archive: tester #711.)
  - the generate filter-only line, its phrases, its place, the chat line unchanged, and the seed words;
  - the eight tables, the 16 new ids and the old ids in `PromptId`;
  - the growth per kind, the lengths, the 82 % bound of every kind and the room.
- [x] 2.2 Bring the tester files that pin a moved id, a length, the old line or a margin to the new values: `tester-filter-line-build-first.test.ts`, `tester-prompt-diet-lines.ts`, `tester-prompt-diet.test.ts`, `tester-full-run2-prompt-fixes.test.ts`, `tester-group-by-identifier-prompt.test.ts`, `tester-readable-names-model.test.ts`, and the others found by grep. (Ticked at archive: tester #711.)

## 3. Measurement (orchestrator)

- [x] 3.1 Anthropic, billed (for the owner to approve), after the implementer's pull request is on `main`: design "Measurement" step 1 to `docs/eval-runs/filter-line-scope/full-{h,s}-{s,n,aw}`. Budget: 100.009 USD spent, cap 115, stop at 112. Check the total before each model; stop when the next model would pass 112. Done: Haiku 580 / 580, Sonnet 579 / 580. Record: `docs/eval-runs/filter-line-scope/README.md`.
- [x] 3.2 Acceptance (design "Measurement"): every failed run gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget. Done, except one Sonnet `aw-orders-by-status-ambiguous` run (4/5) with no root cause found, open in the record. Record: `docs/eval-runs/filter-line-scope/README.md`.
- [x] 3.3 Write `docs/eval-runs/filter-line-scope/README.md`. Keys and `debug-raw.jsonl` never go in a file. It covers: Done. Record: `docs/eval-runs/filter-line-scope/README.md`.
  - the A/B results of `design.md`;
  - results per case and model;
  - `multiple_json` counts;
  - token sums, and USD with the running total;
  - the root causes.

## 4. Closing

- [x] 4.1 Archive the change (`openspec archive filter-line-scope`) after `filter-line-build-first`, whose text of "The prompt says when not to build a Filter" this change modifies. Before that, check that no other change has modified that requirement; if one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request of the 25–26 November prompt changes.)
- [x] 4.2 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
