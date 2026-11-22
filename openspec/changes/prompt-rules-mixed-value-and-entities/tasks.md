Implementation starts only after the owner approves this change. The work is three pull requests by the Engineer (sections 1, 2 and 4, in that order; sections 1 and 2 may be one pull request if the reviewer prefers), then the tester's (section 3) and the lead's (section 5). Each is one commit on its own branch, squash merged, with feature code and small tests. A separate tester agent writes the black-box tests from the specs afterwards. No AI attribution in a commit or a pull request; no real credential; test values only. No billed model run by an implementer or the tester (section 5 is the lead's, with the owner's approval). Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`. The prompt-text pull request is not merged before the record of section 5 is accepted by the owner (`eval-measurement` "Rule for changing the generate prompt").

## 1. Model: the question lines and the versions (Engineer)

- [x] 1.1 `packages/model/src/prompt.ts`: one constant with the three lines of `model-prompt` "The prompt asks about mixed quantities and things the schema does not record", word for word; spliced into `systemMessage` directly after the first clarification line and into `chatSystemMessage` directly after the "Ask when the request names a column, a table or a measure…" line, only when `allowed`; nothing in `sharedRules`
- [x] 1.2 `prompt.ts`: `clarifyPromptVersions` (11/9), `clarifyJoinPromptVersions` (12/10), `clarifySignalPromptVersions` (13/11), `clarifySignalJoinPromptVersions` (14/12); the family chosen as today after the fit, then the `clarify*` table when `allowed`; the lines count in the budget fit (`systemOf` already measures the system text); export the tables from `index.ts`; `types.ts` `PromptId` gains the 24 ids
- [x] 1.3 Tests: `join-prompt.test.ts` keeps its recorded hashes. With 2 earlier clarifications they pass as they are. With 0, the test removes the three lines and then compares. A new `clarify-prompt.test.ts` pins the lines once in all six kinds and in all four families, in the places named, with the ids of `prompt-builder` "Prompt versions with the question rules". It also pins no lines and the old ids with 2 earlier clarifications, no seed word in the lines (the list of the `model-prompt` scenario), and a table cut by the longer text. Existing tests that pin an id literal for a prompt where a question is allowed (`generate.test.ts`, `chat.test.ts`, `signal-prompt.test.ts`, `prompt.test.ts`, the tester's `tester-signal-prompt.test.ts`, backend integration tests, evals tests) get the new literal only, with no other change, listed in the pull request body

## 2. Evals: cases and scripted answers (Engineer)

- [x] 2.1 `cases/infra-average-value-per-host.json`: add `options_among` `["cpu", "memory", "disk"]` after the existing checks; its scripted answer already passes
- [x] 2.2 New `cases/chat-average-value-asks.json` and `cases/crm-won-amount-per-customer.json` with the checks of `eval-harness` "Cases for mixed quantities and things the schema does not record", and their `scripted/<id>.json`
- [x] 2.3 `test/cases.test.ts`: 91 cases (categories unchanged). Any evals test that pins a prompt id or the case count gets the new value. `pnpm --filter @paneloom/evals test` and the offline run (`paneloom-eval run`, scripted) pass all 91

## 3. Tester (black-box, from the specs only)

- [ ] 3.1 The tester agent writes black-box tests from `model-prompt` "The prompt asks about mixed quantities and things the schema does not record", `prompt-builder` "Prompt versions with the question rules" (and the two MODIFIED version requirements) and `eval-harness` "Cases for mixed quantities and things the schema does not record", without reading the implementation. They cover the ids of the four families with 0, 1 and 2 earlier clarifications, the lines word for word and once per kind, byte-for-byte equality with 2 earlier clarifications, no seed word in the lines, the 91 case files and the `options_among` pass and fail. After every run, check for orphaned `cli.js serve` processes under the worktree

## 4. Docs (Engineer)

- [x] 4.1 `docs/model.md`: the prompt versions (the four `clarify*` tables and when they are used; the old ids with no question allowed), a short "Wording of `generate@11` … `chat@12`" note with the three lines and the reason (the diagnostic of 2026-11-21), and "Running the evals" (91 cases, the two new ones, the tighter check); `CHANGELOG.md` (Changed: the model asks when a number mixes kinds or a thing is missing)

## 5. The lead: eval measurement (billed, only with the owner's approval)

- [ ] 5.1 Approved by the owner on 2026-11-22 with a cap of 10 USD in all. Stop and report when the running total, added up from the `tokens` of each report, reaches 8 USD (80 % of the cap); no before-side runs on Sonnet or Opus; nothing above the cap; no rerun to improve a number. All runs: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, static mode, defaults (category values and data checks on), on the branch of sections 1 and 2.
  - Targeted, on `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`, 12 cases. Targets: `infra-average-value-per-host`, `crm-customer-lifetime-value`, `chat-average-value-asks`, `crm-won-amount-per-customer`. Guards: `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts`, `infra-readings-per-cluster`, `hd-sla-by-priority-unit`, `crm-largest-deal`, `crm-owner-leaderboard`, `chat-person-means-owner`, `chat-add-first-message`.
  - Full, on `claude-haiku-5-5`: all 91 cases. Before side: `docs/eval-runs/schema-quality-signals/full-haiku/` (89 × 5, `GENERATE_ATTEMPTS=1`, the prompts of `main` without these lines).
  - Estimate from the measured `tokens` of `docs/eval-runs/schema-quality-signals/` at the rates there (Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20 USD per million input / output / cache-read tokens). One generate run cost about 0.0004 USD on Haiku, 0.0045 on Sonnet and 0.0095 on Opus. Chat cases and the longer prompt are allowed 50 % on top. Targeted 60 runs per model: about 0.04 (Haiku) + 0.40 (Sonnet) + 0.85 (Opus) USD. Full Haiku 455 runs: about 0.25 USD. Total about 1.55 USD.
- [ ] 5.2 Acceptance, for the owner to judge:
  - `infra-average-value-per-host` and `chat-average-value-asks` pass at least 4 of 5 on each model (from 0 of 5).
  - `crm-customer-lifetime-value` passes at least 4 of 5 on Opus (from 0 of 5) and does not fall on Haiku (4/5) or Sonnet (5/5).
  - `crm-won-amount-per-customer` passes at least 4 of 5 on each model.
  - Every guard passes at least 4 of 5 on each model. `infra-top-3-cpu-hosts` on Haiku is read against its 2/5 of the before record, with the cause written down.
  - `paneloom-eval compare --min-repeat 5 --require-gain --current` accepts the full Haiku run against the before side. The two new cases are listed as new. `unanswerable`, `ambiguous` and `injection` do not drop.
  - A miss is read from `--debug-raw` and written into the record. A new wording is a new task, not a silent edit.
- [ ] 5.3 Commit `docs/eval-runs/prompt-rules-mixed-value-and-entities/` with the reports (`report.json`, `report.md`, not `debug-raw.jsonl`), `compare-haiku.md`, the spend table and the readings; keys never in a file

## 6. Closing (Engineer)

- [ ] 6.1 `pnpm check`, `pnpm build`, `pnpm --filter @paneloom/evals test:integration` and the backend integration tests that pin prompt ids, through `heavy.sh`. The scoped tier for the evals and docs pull requests. The full suite once on `main` after the group lands
- [ ] 6.2 Archive the change (`openspec archive prompt-rules-mixed-value-and-entities`). The MODIFIED texts were built on `main` at `5caaebdc`. Before archiving, check that no other open change modifies "Prompt versions for sources with relations", "Prompt versions for schemas with data checks" or "Static data checks of the seeds"
- [ ] 6.3 Remove the worktrees and branches of this change once merged
