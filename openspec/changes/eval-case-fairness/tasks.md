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

- [x] 1.1 `src/checks.ts`: `result_values` with `anyColumnOrder`. `src/cases.ts` validates the new parameter (a boolean) and the case field `rule` (`quote` a non-empty string; `names` and `absent` arrays of strings; `gap` a boolean). Unit tests cover the scenario "Swapped dimensions" and a malformed `rule`.
- [x] 1.2 The case files: exactly the changes of the spec requirements "Customer totals count each customer once", "Cases accept each reasonable reading" and "Loose cases are tightened", and the `rule` of every case in the scenario "The rules". Nothing else changes.
- [x] 1.3 (the case hashes are in `FAIRNESS_CASES`, beside `CHANGED_CASES`, in `tester-table-selection.test.ts`) The two scripted files of "Two scripted files change". Then update the hashes:
  - their new hashes in `SIMPLE_HASHES` (`simple-tier-guard.test.ts`) and `tester-main-hashes.json`, with a one-line comment naming this change;
  - every edited case file in `CHANGED_CASES` (`tester-table-selection.test.ts`), with the same comment.
- [x] 1.4 `src/guards.ts`, exported from `src/index.ts` (requirement "Guard functions"):
  - `lintCases(cases, allowlist)`: the five lints, the allowlist and stale entries, with `MAX_JOIN_DEPTH` from `@paneloom/catalog`. Category-value and distinct keys without a table name belong to the one table of their dataset;
  - `checkRules(cases)`: the prompt built with `buildPrompt`, or the chat prompt, of `@paneloom/model` on `schemaForCase` (with `buildSelectionPrompt` too, for a tier that selects);
  - `checkKnownAnswers` and `checkExpectedSql` (used in section 2).
- [x] 1.5 The offline tests:
  - `test/case-lints.test.ts`: `lintCases` on the committed cases with the allowlist constant of the scenario "The allowlist" returns nothing;
  - `test/case-rules.test.ts`: `checkRules` returns nothing.
- [x] 1.6 The tests that list the case and scripted directories (`cases.test.ts`) ignore `*.sql`, `*.alternatives.json` and `*.wrong.json`. `schema-names.test.ts` also reads the alternatives files, and not the wrong files.
- [x] 1.7 `pnpm --filter @paneloom/evals test`, `typecheck` and `lint` pass. Every case passes offline with its scripted answer.

## 2. Known answers and SQL (Engineer, second pull request)

- [x] 2.1 `scripted/<id>.alternatives.json`:
  - one entry per reading of "Cases accept each reasonable reading" and "Customer totals count each customer once";
  - enough entries that every top-level `any_of` alternative of every case is taken;
  - the in-code alternatives of `adventureworks.aw.test.ts` (six) and the view paths of `execute.integration.test.ts` (three) become entries, and the code lists are removed.
- [x] 2.2 `scripted/<id>.wrong.json` for the cases of those three requirements only, holding at least the wrong answer each names (for `shop-customer-order-totals`, the answer grouped by name; for the unfair cases, the reading the case still rejects). The 11 cases that only gain `rule` get no wrong file.
- [x] 2.3 `cases/<id>.sql` for every case with a result check, in every dataset.
  - Write each statement from the request and the seed, not from the scripted query.
  - Where a statement gives another value than the case, stop and report it. Do not change the value to match.
- [x] 2.4 `execute.integration.test.ts` calls `checkKnownAnswers` and `checkExpectedSql` for every dataset except `adventureworks`, and `adventureworks.aw.test.ts` calls them for `adventureworks`. Both expect no failures.
- [x] 2.5 `pnpm --filter @paneloom/evals test:integration` and `test:aw` pass. The pull request body gives the counts: entries per file kind, SQL statements, and coverage of `any_of` alternatives.

## 3. Tester (black-box, from the specs only)

The Engineer writes the case files, the known answers and the SQL. The tester tests the guards themselves through the functions of "Guard functions", on copies in a temporary directory, never on edits of the committed files.

- [ ] 3.1 The tests:
  - `anyColumnOrder`, with and without the flag;
  - `checkKnownAnswers`:
    - a planted failing alternative, a planted passing wrong answer and a removed alternative (a dead `any_of` branch) each give exactly their failure;
    - the committed files give none;
  - `checkExpectedSql`: a changed expected value and a missing statement each fail;
  - `checkRules`: a missing `rule`, a quote not in the prompt, a missing name and an absent word that is a column each fail;
  - `lintCases`: each of the five lints fires on a crafted case, an allowlist entry silences it, and a stale entry fails;
  - the scenarios "Two customers with one name", "The outlier left out, unsaid" and "Swapped dimensions", in execute mode where they need it.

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

- [ ] 5.1 Archive the change after the owner accepts the baseline, and after `real-schema-adventureworks` is archived. If 5.2 is still open then, it moves to the tasks of the prompt change that states the depth limit, and is ticked here as moved.
- [ ] 5.2 When a prompt change states `MAX_JOIN_DEPTH` in `JOIN_RULES`, the same change removes the allowlist entry of `aw-units-by-category-too-deep` and its `failed` acceptance, and `gap` from its rule.
- [ ] 5.3 Remove the worktree and the branch of each merged pull request.
