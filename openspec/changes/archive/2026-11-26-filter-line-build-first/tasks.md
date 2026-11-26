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

- [x] 1.1 `packages/model/src/prompt.ts`, `systemMessage`, question-allowed block: replace the generate filter-only line with the `generate` line of `model-prompt` "The prompt says when not to build a Filter", word for word (580 characters). The chat filter-only line, the forecast line, the clarification line and the ASK lines are not touched.
- [x] 1.2 `sharedRules`, the assumptions line: `what is excluded, a Filter asked for but not built; no number from the data` becomes `what is excluded, a Filter left out by the Filter rule below; no number from the data`. This covers both the `Every widget except a Filter` and the `The replacement widget` forms.
- [x] 1.3 Version tables:
  - `promptVersions` 111 / chat 109, `joinPromptVersions` 112 / 110, `signalPromptVersions` 113 / 111, `signalJoinPromptVersions` 114 / 112;
  - `clarifyPromptVersions` 115 / 113, `clarifyJoinPromptVersions` 116 / 114, `clarifySignalPromptVersions` 117 / 115, `clarifySignalJoinPromptVersions` 118 / 116;
  - if another change took these, use the next free numbers and say so in the pull request;
  - the comment over the tables names the moved ids, which are no longer built;
  - `packages/model/src/types.ts`: `PromptId` gains the 48 ids; every old id stays.
- [x] 1.4 Non-tester tests, smallest change, each listed in the pull request body:
  - `prompt-lines.ts` (template G and the filter-only and assumptions lines);
  - `prompt-texts.test.ts`:
    - all 56 rows rehashed;
    - measured lengths `generate` 9 484, 11 186, 10 807, 12 509 and `chat` 12 278, 14 010, 13 601, 15 333;
    - the bound of `generate` and its kin 0.80 becomes 0.82, the same as chat (least margin 145 characters, `generate` plain 9 484 of 9 629);
  - `join-prompt.test.ts`, `selection-fit-same.test.ts`;
  - `prompt-room.test.ts`: the bounds stay 20 500 / 4 000 and pass with 20 381 / 4 119;
  - the tests that name a moved id (`grep -rn 'generate@10[3-9]\|generate@110\|repair@1[01][0-9]\|chat@10[1-8]\|chat-repair@10[1-8]' packages/*/test`) across model, evals and backend;
  - the tests that pin the old filter-only line, `build that with no question`, or `a Filter asked for but not built`.
- [x] 1.5 `docs/model.md`: the version table, the list of earlier ids, the filter-only line, the assumptions line and the size bound. A `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.6 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1. Stop every service you started. Check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: run on main at 0ef1a641 with all six changes: `pnpm check`, `pnpm build`, evals `test:integration` 93/93 on a throwaway PostgreSQL bound to 127.0.0.1 (removed); no orphan `cli.js serve`.)

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff, a test for each MODIFIED and ADDED scenario: (Ticked at archive: tester #709.)
  - the generate filter-only line, its place, the chat line unchanged, and the seed words;
  - the assumptions line in both forms, and the old phrase gone;
  - the eight tables and the old ids in `PromptId`;
  - the growth per kind, the lengths, the 82 % bound of every kind and the room.
- [x] 2.2 Bring the tester files that pin a moved id, a length, an old line or the 0.80 bound to the new values: `tester-prompt-diet-lines.ts`, `tester-prompt-diet.test.ts`, `tester-full-run-prompt-fixes.test.ts`, `tester-full-run2-prompt-fixes.test.ts`, and the others found by grep. (Ticked at archive: tester #709.)

## 3. Measurement (orchestrator)

- [x] 3.1 Anthropic, billed (approved by the owner), after the implementer's pull request is on `main`: design "Measurement" step 1 to `docs/eval-runs/filter-line-build-first/targeted-s`. Budget: 94.598 USD spent, cap 105, stop at 102. Check the running total first. Not run as a separate set: the A/B and the confirmation of `design.md`, and the guards in the full run, cover it. Record: `docs/eval-runs/filter-line-build-first/README.md`.
- [x] 3.2 Design "Measurement" step 2: the full Haiku and Sonnet run, all tiers including AdventureWorks, `--repeat 5`, execute, to `docs/eval-runs/filter-line-build-first/full-{h,s}-{s,n,aw}`. Check the total before each model; stop when the next model would pass 102. Done: Haiku 574 / 580, Sonnet 575 / 580. Record: `docs/eval-runs/filter-line-build-first/README.md`.
- [x] 3.3 Acceptance (design "Measurement"): every failed run gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget. Done; Haiku `crm-won-amount-per-customer` led to `filter-line-scope`, Sonnet `aw-orders-by-status-ambiguous` (0/5) has no root cause found and is open. Record: `docs/eval-runs/filter-line-build-first/README.md`.
- [x] 3.4 Write `docs/eval-runs/filter-line-build-first/README.md`. Keys and `debug-raw.jsonl` never go in a file. It covers: Done. Record: `docs/eval-runs/filter-line-build-first/README.md`.
  - the A/B and confirmation results of `design.md`;
  - results per case and model;
  - `multiple_json` counts;
  - token sums, and USD with the running total;
  - the root causes.

## 4. Closing

- [x] 4.1 Archive the change (`openspec archive filter-line-build-first`) after `full-run-prompt-fixes` and `full-run2-prompt-fixes`, whose texts of the two MODIFIED requirements this change builds on. Before that, check that no other change has modified either requirement; if one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request of the 25–26 November prompt changes.)
- [x] 4.2 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
