Implementation starts only after the owner approves this change. This change is based on `feat/real-schema-adventureworks` (#628). The implementation branches start from `main` once #628 is merged, or else from that branch.

**The pull requests:**

1. The Engineer's harness and case pull request (section 1).
2. The Engineer's known-answers pull request (section 2).
3. The tester's pull request (section 3).
4. The lead's baseline record (section 4).
5. Closing (section 5).

**Rules for every pull request:**

- One commit on its own branch, squash merged.
- No AI attribution in a commit or a pull request.
- No real credential; test values only.
- No billed model run by the Engineer or the tester.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- No product package changes (`packages/data`, `model`, `catalog`, `backend`, `frontend`). Importing their exports in a test is fine. If a change there seems needed, stop and ask.
- No downloaded file is committed or executed on the host.
- After every test run, check `ps` for orphaned `cli.js serve` processes, and `docker ps -a` for `pa-evals-*` containers that the run started.

## 1. Harness and cases (Engineer, first pull request)

- [ ] 1.1 `src/checks.ts`: `result_values` with `anyColumnOrder` (design decision 2). `src/cases.ts` validates the parameter (a boolean) and the new case fields:
  - `rule`: an object whose `id` is one of the nine ids of design "Rules";
  - `lintOk`: an object of lint id to a non-empty string.

  Unit tests cover the scenario "Swapped dimensions" and a wrong `rule` id.
- [ ] 1.2 The case files of design "Unfair cases" and "Loose cases", exactly as listed, and `rule` on the 27 cases of design "Rules", with their params. `lintOk` goes on the three cases of design "Lints", with those reasons.
  - `shop-segment-category-matrix` gets `category` `comparison`.
  - `shop-revenue-by-region` drops `uses_column` `market`.
  - Nothing else changes.
- [ ] 1.3 `scripted/shop-customer-order-totals.json` groups by `customers.id` and `customers.name`, with an assumption that says so. Then update the hashes:
  - its new hash in `SIMPLE_HASHES` (`simple-tier-guard.test.ts`) and `tester-main-hashes.json`, with a one-line comment naming this change;
  - every edited case file in `CHANGED_CASES` (`tester-table-selection.test.ts`), with the same comment.

  No other scripted file changes.
- [ ] 1.4 `test/case-rules.test.ts` (requirement "A cited rule for every question"):
  - the quotes of design "Rules" are fixed in the test as strings;
  - the prompt is built with `buildPrompt` (or the chat prompt) of `@paneloom/model` on `schemaForCase`;
  - the mechanical check of each id.
- [ ] 1.5 `test/case-lints.test.ts` (requirements "Lints of the checks" and "Lints against the schema"):
  - the seven lints of design "Lints";
  - `lintOk`, and stale entries;
  - `MAX_JOIN_DEPTH` from `@paneloom/catalog`;
  - the static schema, `seedDistinct`, `seedCategoryValues` and `seedSignals`. Keys without a table name belong to the one table of their dataset.

  Each lint gets one unit test on a changed copy of a real case.
- [ ] 1.6 The tests that list the case and scripted directories (`cases.test.ts`) ignore `*.sql`, `*.alternatives.json` and `*.wrong.json`. `schema-names.test.ts` also reads the alternatives files, and not the wrong files.
- [ ] 1.7 `pnpm --filter @paneloom/evals test`, `typecheck` and `lint` pass. Every case passes offline with its scripted answer.

## 2. Known answers and SQL (Engineer, second pull request)

- [ ] 2.1 `scripted/<id>.alternatives.json` (design decision 1):
  - for every case with a top-level `any_of`, enough entries that every alternative is taken;
  - for the cases of design "Unfair cases", one entry per listed reading;
  - the in-code alternatives of `adventureworks.aw.test.ts` (six) and the view paths of `execute.integration.test.ts` (three) become entries, and the code lists are removed.
- [ ] 2.2 `scripted/<id>.wrong.json` for every case that section 1 edited: at least the answer in the last column of design "Loose cases", and for the unfair cases the reading excluded (for `shop-customer-order-totals` the answer grouped by name).
- [ ] 2.3 `cases/<id>.sql` for every case with a result check, in every dataset (design decision 1).
  - Write each statement from the request and the seed, not from the scripted query.
  - Where a statement gives another value than the case, stop and report it. Do not edit the value to match.
- [ ] 2.4 The tests:
  - `execute.integration.test.ts` runs the known answers (pass, fail, coverage) and the SQL of every dataset except `adventureworks`;
  - `adventureworks.aw.test.ts` does the same for `adventureworks`.

  Each failure names the case, the file and the entry or check.
- [ ] 2.5 `pnpm --filter @paneloom/evals test:integration` and `test:aw` pass. The pull request body gives the counts: entries per file kind, SQL statements, and coverage of `any_of` alternatives.

## 3. Tester (black-box, from the specs only)

- [ ] 3.1 From the nine requirements of this change, without reading the implementation:
  - `anyColumnOrder`, with and without the flag;
  - the scenarios of "Customer totals count each customer once" and "Cases accept each reasonable reading", in execute mode against the seeds. Build the answers from the requirement text and design "Unfair cases";
  - "Loose cases are tightened": the wrong answers of design "Loose cases", one per case, written by the tester and not copied from the wrong files;
  - "Known answers of a case": a temporary failing alternative, a passing wrong answer and a dead alternative each fail the guard. Use copies in a temporary directory, never edits of the committed files;
  - "Expected values from hand-written SQL": a changed expected value and a missing statement each fail;
  - "A cited rule for every question": the three scenarios;
  - the two lint requirements: each of the seven lints fires on a crafted case, `lintOk` silences it, and a stale `lintOk` fails.

  A bug found is committed as `it.fails("BUG: ...")`. No billed run.

## 4. The lead: baseline (billed, only with the owner's approval)

- [ ] 4.1 Runs, all with `GENERATE_ATTEMPTS=1`, `--execute`, `--repeat 5` and `--debug-raw` (the raw file is not committed), the models in this order: `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5` (`ANTHROPIC_MODEL`).
  - The full set is 118 cases, as two runs per model:
    - the six SQL-seeded and generated datasets, against a throwaway PostgreSQL of the pinned image on `127.0.0.1`, with `PANELOOM_EVAL_DATABASE_URL`:

      ```
      paneloom-eval run --provider anthropic --dataset crm --dataset infra --dataset helpdesk --dataset shop --dataset erp --dataset enterprise --repeat 5 --execute --out <dir>
      ```

    - `adventureworks`, through the loader:

      ```
      node packages/evals/scripts/adventureworks.mjs -- paneloom-eval run --provider anthropic --dataset adventureworks --repeat 5 --execute --out <dir>
      ```

  - Haiku first. If it shows a harness, loader or case bug (not a model miss), that is fixed before Sonnet and Opus run. There is no pass-rate gate and no rerun to improve a number.

  **Estimate.** Rates in USD per million input / output / cache-read tokens are Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10 and Opus 5.5 4 / 20 / 0.20. The estimate is scaled from the committed reports:
  - `2026-11-22-sonnet-opus-full`: Sonnet 1.43 USD for 315 static runs, 0.44 USD for 30 `erp`/`enterprise` runs;
  - the `real-schema-adventureworks` estimate for the 60 AdventureWorks runs.

  | Run (590 runs per model) | USD |
  | --- | --- |
  | Haiku | about 0.5 |
  | Sonnet | about 4.5 |
  | Opus | about 9 |
  | **All** | **about 15** |

  **The cap** is shared by every billed run of the owner's current budget: 55 USD in all.
  - Before each run, the lead adds up the running total from `tokens` of every report counted against that cap.
  - The lead stops and reports when the total reaches 52 USD. Nothing goes above 55 USD.
  - If this change's own runs pass 25 USD (the estimate plus 70 %), the lead stops: something loops or the estimate is wrong.
- [ ] 4.2 `docs/eval-runs/eval-case-fairness/README.md` and the six reports (`report.json`, `report.md`):
  - the pass rates by case and model, and the spend table with the running total of the cap;
  - for each case this change edits, which alternative the models took (read from the raw answers);
  - a root-cause line for every case below 5 of 5. Every failure is analysed: a model miss, a case bug or a prompt-contract gap (the last go to the list of the proposal "Not in this change").

## 5. Closing (Engineer)

- [ ] 5.1 Archive the change after the owner accepts the baseline, and after `real-schema-adventureworks` is archived.
- [ ] 5.2 Remove the worktree and the branch of each merged pull request.
