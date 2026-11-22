Implementation starts only after the owner approves this change. The work is three pull requests by the Engineer (sections 1, 2 and 4, in that order; sections 1 and 2 may be one pull request if the reviewer prefers), then the tester's (section 3) and the lead's (section 5). Each is one commit on its own branch, squash merged, with feature code and small tests. A separate tester agent writes the black-box tests from the specs afterwards. No AI attribution in a commit or a pull request; no real credential; test values only. No billed model run by an implementer or the tester (section 5 is the lead's, with the owner's approval). Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`. The prompt-text pull request is not merged before the record of section 5 is accepted by the owner (`eval-measurement` "Rule for changing the generate prompt"). The amendment of 2026-11-22 (views, question size, one column per alias, record lists, and the shop selection) is part of sections 1 to 6. The paused #600 implements the first plan only. The Engineer brings it up to this text on its branch, or replaces it with a new pull request; either way it is one commit.

## 1. Model: the question lines and the versions (Engineer)

- [x] 1.1 `packages/model/src/prompt.ts`, all lines word for word from `model-prompt`:
  - one constant with the three lines of "The prompt asks about mixed quantities and things the schema does not record";
  - one with the line of "The prompt gives the size of a question";
  - the four lines of "The prompt says what a view is and how a table shows records" in `sharedRules`: the view line after "Every array of a query is required, also when empty.", and the two DataTable lines and their example after the Filter line, before `SIGNAL_RULES`;
  - in `systemMessage`, only when `allowed`: the size line directly after the first clarification line, then the three lines;
  - in `chatSystemMessage`, only when `allowed`: the size line directly after the clarification shape line ("If the request cannot be done without a choice from the person …"), and the three lines directly after the "Ask when the request names a column, a table or a measure…" line;
  - `packages/catalog` unchanged
- [x] 1.2 `prompt.ts`, the ids of `prompt-builder` "Prompt versions of the question and widget rules":
  - the four existing tables take the values 15/13, 16/14, 17/15 and 18/16;
  - new `clarifyPromptVersions` (19/17), `clarifyJoinPromptVersions` (20/18), `clarifySignalPromptVersions` (21/19) and `clarifySignalJoinPromptVersions` (22/20);
  - the family is chosen as today after the fit, then the `clarify*` table when `allowed`;
  - the lines count in the budget fit (`systemOf` already measures the system text);
  - export the new tables from `index.ts`;
  - `types.ts` `PromptId` gains the 48 ids and keeps the old ones;
  - ids 11 to 14 (chat 9 to 12) are not used;
  - `select.ts` unchanged
- [x] 1.3 Tests:
  - `join-prompt.test.ts` keeps its recorded hashes. With 0 and with 2 earlier clarifications, it removes the lines of this change and then compares.
  - A new `clarify-prompt.test.ts` pins every line of this change once, in the places named, in all six kinds and all four families, with 0 and 2 earlier clarifications and the ids of `prompt-builder` "Prompt versions of the question and widget rules".
  - It also pins: no question lines and no size line with 2; no `clarification` with 2; no seed word in any new line (the lists of the `model-prompt` scenarios); the size line's numbers against the parser (200/201, 80/81); `select@2` messages unchanged; `describeCatalog()` unchanged; a table cut by the longer text. Existing tests that pin an id literal for a prompt where a question is allowed (`generate.test.ts`, `chat.test.ts`, `signal-prompt.test.ts`, `prompt.test.ts`, the tester's `tester-signal-prompt.test.ts`, backend integration tests, evals tests) get the new literal only, with no other change, listed in the pull request body

## 2. Evals: cases and scripted answers (Engineer)

- [x] 2.1 `cases/infra-average-value-per-host.json`: add `options_among` `["cpu", "memory", "disk"]` after the existing checks; its scripted answer already passes
- [x] 2.2 New `cases/chat-average-value-asks.json` and `cases/crm-won-amount-per-customer.json` with the checks of `eval-harness` "Cases for mixed quantities and things the schema does not record", and their `scripted/<id>.json`
- [x] 2.3 `test/cases.test.ts`: two cases more than `main` (105 with `eval-and-parse-fixes`, 92 in the simple tier; categories unchanged). Any evals test that pins a prompt id or the case count gets the new value. `pnpm --filter @paneloom/evals test` and the offline run (`paneloom-eval run`, scripted) pass all cases
- [x] 2.4 *(Superseded by the owner's decision of 2026-11-22, budget and repair: with the budget of 24 000 the `shop` seed fits again and does not select.)* Measure offline that no `crm`, `infra`, `helpdesk` or `shop` case selects, and record the margins under the budgets on the pull request
- [x] 2.5 The simple-tier guard of `table-selection` 4.5 stays on all four simple seeds: no `select@2`, the 89 older scripted files byte for byte unchanged; the two new cases are listed as added later
- [x] 2.6 Budget and context (owner, 2026-11-22): `promptLimits.budgetChars` 24 000 (`prompt-builder` "Limits and input checks"); the Ollama default `numCtx` 16384 (`ollama-client`, `packages/model/src/ollama.ts`, `config.ts`, the `OLLAMA_NUM_CTX` row and text of `docs/model.md`). `selectionLimits.budgetChars` stays 20 000
- [x] 2.7 Repairs carry no question lines (`model-prompt`): `repair`, `edit-repair` and `chat-repair` hold the size line where a question is allowed but not the three lines; the ids stay per kind (`prompt-builder` "Prompt versions of the question and widget rules"). The budget tests that used `priorClarifications: 2` as a workaround use the original inputs again
- [x] 2.8 Step 2 never leaves out a pinned or chosen table (`table-selection` "The schema of step 2"): `fitStepTwo` in `packages/model/src/flow.ts` cuts columns of the pinned and chosen tables before one is left out, for the first prompt and every repair; tests on a wide schema and on `erp-spend-by-supplier-country`

## 3. Tester (black-box, from the specs only)

- [x] 3.1 The tester agent writes black-box tests from the specs only, without reading the implementation: (ticked 2026-11-22: tests merged as #614; closing steps at the archive pull request, full suite by the lead on main right after)
  - from `model-prompt`: the three ADDED requirements of this change;
  - from `prompt-builder`: "Prompt versions of the question and widget rules" and the two MODIFIED version requirements;
  - from `eval-harness`: "Cases for mixed quantities and things the schema does not record" and "Three schema tiers".

  They cover:
  - the ids of the four families with 0, 1 and 2 earlier clarifications;
  - every line word for word and once per kind, in its place;
  - byte-for-byte equality with the lines removed;
  - no seed word in the lines;
  - the size line against the parser;
  - `select@2` unchanged;
  - the case count and the `options_among` pass and fail;
  - the shop cases that select, and the guard on the other three seeds. After every run, check for orphaned `cli.js serve` processes under the worktree

## 4. Docs (Engineer)

- [x] 4.1 `docs/model.md`:
  - the prompt versions: the eight tables and when each is used; the old ids no longer built; 11 to 14 skipped;
  - a short "Wording of `generate@15` … `chat@20`" note with the new lines and their reasons (the diagnostic of 2026-11-21 and the root-cause analyses of 2026-11-22);
  - the budget of 24 000 and the Ollama context of 16384, and in "Table selection" that step 2 cuts columns of the pinned and chosen tables before it leaves one out, with the measured margins of the simple seeds (the `shop` chat cases are about 160 characters under the chat budget, a fragile margin);
  - "Running the evals": the case count, the two new cases, the tighter check, the guard on the four simple seeds.

  `CHANGELOG.md` (Changed): the model asks when a number mixes kinds or a thing is missing; it keeps questions within the limits; it uses a curated view on step 2; it shows each column once and a list of records without a bucket; the prompt budget is 24 000 characters and the Ollama default context 16384 tokens; step 2 keeps every chosen table

## 5. The lead: eval measurement (billed, only with the owner's approval)

- [x] 5.1 Approved by the owner on 2026-11-22. The cap is 30 USD in all, shared with the table-selection rerun; the lead tracks the running total. Stop and report when the running total, added up from the `tokens` of each report at the current prices (named in the record), reaches 24 USD. Nothing above the cap, no before-side runs on Sonnet or Opus, no rerun to improve a number.

  All runs: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, static mode, defaults (category values and data checks on), on the branch of sections 1 and 2. For the `erp` and `enterprise` cases, use execute mode where `docs/model.md` says to. Order:
  1. **Full, on `claude-haiku-5-5`**: every case. It also holds the targeted set below, so Haiku gets no separate targeted run. Before side: the latest committed full Haiku record on `main` (`docs/eval-runs/table-selection/`, or the rerun after `eval-and-parse-fixes` if the lead has one; the record names which).
  2. **Targeted, on `claude-sonnet-5-5`**, then **on `claude-opus-5-5`**, 36 cases:
     - targets of the first plan: `infra-average-value-per-host`, `crm-customer-lifetime-value`, `chat-average-value-asks`, `crm-won-amount-per-customer`;
     - targets of the amendment: `crm-lead-name-filter-only`, `crm-direction-source-table`, `crm-recent-leads`, `ent-shipments-by-carrier`, `ent-web-orders-per-month`, `ent-chat-add-tickets-by-priority`;
     - guards of the first plan: `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts`, `infra-readings-per-cluster`, `hd-sla-by-priority-unit`, `crm-largest-deal`, `crm-owner-leaderboard`, `chat-person-means-owner`, `chat-add-first-message`;
     - guards of the amendment: `ent-view-account-revenue`, `ent-overtime-by-department`;
     - the 16 `shop` cases (with `chat-join-add-by-market`), now running selection where they no longer fit.

  Estimate. It uses the measured per-run tokens of `docs/eval-runs/schema-quality-signals/full-haiku/` (about 860 input, 710 output and 4 400 cache-read tokens per run; output taken as about 700 on Sonnet and Opus), about 1 500 more input tokens per `shop` run for the selection, and about 11 000 input tokens per `enterprise` run (`table-selection` 9.1). Prices are the lead's rates in `docs/eval-runs/schema-quality-signals/README.md`, from the Anthropic pricing reference (Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20 USD per million input / output / cache-read tokens; check the current price before the run):

  | Run | Cost |
  | --- | --- |
  | Haiku full, 105 × 5 | about 0.35 USD |
  | Sonnet targeted, 36 × 5 | about 2.3 USD |
  | Opus targeted, 36 × 5 | about 4.6 USD |
  | **Total** | **about 7 USD; 6 to 10 with adaptive thinking** |

  If the running total of both changes would pass 24 USD before the Opus run ends, the lead stops at 24 USD and reports what is done.
- [x] 5.2 Acceptance, for the owner to judge (accepted by the owner 2026-11-22, record in docs/eval-runs/prompt-rules-mixed-value-and-entities/README.md):
  - `infra-average-value-per-host` and `chat-average-value-asks` pass at least 4 of 5 on each model (from 0 of 5).
  - `crm-customer-lifetime-value` passes at least 4 of 5 on Opus (from 0 of 5) and does not fall on Haiku (4/5) or Sonnet (5/5).
  - `crm-won-amount-per-customer` passes at least 4 of 5 on each model.
  - `crm-lead-name-filter-only`, `crm-direction-source-table` and `crm-recent-leads` pass at least 4 of 5 on each model, Haiku included (not only "no drop" against the before side).
  - `ent-shipments-by-carrier`, `ent-web-orders-per-month` and `ent-chat-add-tickets-by-priority` pass at least 4 of 5 on each model. The record counts, per model, the runs that built on the curated view and the runs whose step-2 schema held it, read from `--debug-raw`. This is a reading, not a gate: both paths are right.
  - Every guard passes at least 4 of 5 on each model. `ent-overtime-by-department` never builds on `rpt_employee_headcount`. `infra-top-3-cpu-hosts` on Haiku is read against the before record, with the cause written down.
  - Every `shop` case passes at least 4 of 5 on Sonnet and Opus, and does not drop on Haiku in `compare`. Every `shop` run whose prompt did not fit has a selection; one without `via` `"model"` is read and written into the record (a reading, not a gate).
  - `paneloom-eval compare --min-repeat 5 --require-gain --current` accepts the full Haiku run against the before side. The two new cases are listed as new. `unanswerable`, `ambiguous` and `injection` do not drop.
  - Every target above (the first plan's and the amendment's) must reach at least 4 of 5 on Haiku as well; a Haiku target that only does not drop is not accepted.
  - A miss is read from `--debug-raw` and written into the record. Reading a miss is not a gate: it explains a number, it does not pass a case. A new wording is a new task, not a silent edit.
- [x] 5.3 Commit `docs/eval-runs/prompt-rules-mixed-value-and-entities/` with the reports (`report.json`, `report.md`, not `debug-raw.jsonl`), `compare-haiku.md`, the spend table and the readings; keys never in a file

## 6. Closing (Engineer)

- [x] 6.1 `pnpm check`, `pnpm build`, `pnpm --filter @paneloom/evals test:integration` and the backend integration tests that pin prompt ids, through `heavy.sh`. The scoped tier for the evals and docs pull requests. The full suite once on `main` after the group lands (ticked 2026-11-22: tests merged as #614; closing steps at the archive pull request, full suite by the lead on main right after)
- [x] 6.2 Archive the change (`openspec archive prompt-rules-mixed-value-and-entities`) after `table-selection` and `eval-and-parse-fixes`: (ticked 2026-11-22: tests merged as #614; closing steps at the archive pull request, full suite by the lead on main right after)
  - "Three schema tiers" exists only once `table-selection` is archived (validate says so as INFO until then);
  - its MODIFIED text was built on the `table-selection` delta at `944b153d`, and the other MODIFIED texts on `main` at `5caaebdc` (unchanged at `944b153d`);
  - before archiving, check that no other open change modifies those four requirements; if one landed in between, rebuild the MODIFIED text on it;
  - if "Cases for table selection" still says that the existing scripted files do not change, add the `shop` exception of "Three schema tiers" to it in the same archive pull request
- [x] 6.3 Remove the worktrees and branches of this change once merged (ticked 2026-11-22: tests merged as #614; closing steps at the archive pull request, full suite by the lead on main right after)
