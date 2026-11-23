Implementation starts only after the owner approves this change.

**The pull requests.** The work is two implementer pull requests: sections 1 and 2 together, then section 3 with section 4. After them come the tester's (section 5) and the lead's measurement (section 6).

**Rules for every pull request.**

- Each pull request is one commit on its own branch, squash merged.
- No AI attribution in a commit or a pull request.
- No real credential; test values only.
- No billed model run by an implementer or the tester.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- No downloaded file is committed or executed on the host. `install.sql` runs only inside the throwaway container.
- No product package changes (`packages/data`, `model`, `catalog`, `backend`, `frontend`); if one seems needed, stop and ask.

## 1. Loader (Engineer)

- [x] 1.1 `packages/evals/scripts/pg-container.mjs`: move the container start, readiness and removal of `run-integration.mjs` there without changing its behaviour (pinned image of `deploy/compose.yaml`, `127.0.0.1`, random password, removal by name on every exit path). `run-integration.mjs` uses it, and `test:integration` stays green
- [x] 1.2 `scripts/aw-csv.mjs`: `convertCsv(text)`, a port of `update_csvs.rb` at the pinned commit, with the MIT notice of Polangeles LTD at the top. Unit tests use small hand-written inputs, not the downloaded files: a `+|`/`&|` file with a multi-line field, a NUL in the first part, a GIF hex value and an XML part; a file with a BOM only; a file with `&|` line ends and a `\tE6100000010C` value; a plain file (`null`)
- [x] 1.3 `scripts/adventureworks.mjs` (`design.md` decision 3):
  - pins, cache, `fetch` with the 32 MB cap and the temporary name, sha256 on every run, `download_changed`;
  - the in-memory zip reader (stored and deflate entries), conversion to a temporary directory;
  - container, `docker cp`, `psql -v ON_ERROR_STOP=1` inside the container;
  - the flattening transaction with the count check (`unexpected_shape`), `ANALYZE`, the read-only role;
  - the child command with `PANELOOM_EVAL_DATABASE_URL`, the 5-minute limit, removal, and the exit code.

  Unit tests cover the hash check (a changed byte), the zip reader on a small zip made in the test, and that no URL or password reaches stdout or stderr
- [x] 1.4 `loadSeed`/`dropSeed`: `adventureworks` is a dataset. `loadSeed` checks only (`seed_not_loaded`, `unexpected_shape`, the existing internal-store and connection rules), and `seedDatasets` and the `invalid_dataset` message include it

## 2. Static schema and the pinned check (Engineer, same pull request as 1)

- [x] 2.1 `src/cases.ts` and `src/schemas.ts`:
  - `adventureworks` in `datasets`, `DatasetName` and `MULTI_TABLE`;
  - `tierOf` gives `"real"`;
  - `byTier.real` in the runner, `toMarkdown` and `compare` (an older report reads `real` as 0 of 0).

  The `One tier` scenario's expected `byTier` gains `real`
- [x] 2.2 `gen:adventureworks` (`package.json`): write `seeds/adventureworks.schema.json` (`{ pins, schema }`, `namespace` `"adventureworks"`, category values sorted) through the loader, and commit it. The static exports come from the file, keyed `table.column`
- [x] 2.3 `test:aw` (`package.json`, `vitest.aw.config.ts` with `include: ["test/**/*.aw.test.ts"]`) through the loader: the pins, the deep-equal of a fresh introspection, and the flattening scenario. The offline unit test covers the counts, "does not fit" and "the catalog fits" from the file
- [x] 2.4 Load twice and compare the two introspections. Any field that differs (one that depends on `ANALYZE` sampling) is normalised or left out of the comparison, with a comment saying which field and why. Record the result in the pull request

## 3. Cases and scripted answers (Engineer, second pull request)

- [x] 3.1 The 12 case files and scripted files of `eval-harness` "Cases on a real schema", and their ids in `caseIds`. The scripted queries are the ones the lead checked (`design.md` decision 6); write each dashboard as a valid one, with layouts and `props.columns` where a component needs them
- [x] 3.2 Add the execute-mode truth to `test:aw`: run the scripted provider on the `aw-*` cases with `mode: "execute"`, and run each listed alternative query (`totaldue`, the table path for headcount, the null groups) as an extra scripted answer. The depth-limit scenario is a unit test on the validator
- [x] 3.3 The offline run is green with every case, and the `simple` tier guard is unchanged
- [x] 3.4 After the billed run (owner, 2026-11-23): correct `aw-orders-by-status-ambiguous` (work orders have no `status`) and add the guard "Case names exist in the schema" (`test/schema-names.test.ts`) over every case, with `"absent": true` for a deliberate missing name

## 4. Docs (Engineer, with section 3)

- [x] 4.1 `docs/model.md` "Running the evals": the `real` tier, what it needs (Docker, network once), `test:aw`, and the command of the measurement:

  ```
  node packages/evals/scripts/adventureworks.mjs -- paneloom-eval run --provider anthropic --dataset adventureworks --repeat 5 --execute --out eval-report
  ```

  Add one paragraph on the data's origin and licence, saying it is not committed, and on the facts of `design.md` "What the real schema shows" that a user may meet: one schema per source, the depth limit of 3, and padded `char(n)` values
- [x] 4.2 `docs/release-checklist.md`: run `test:aw` before a release (owner's answer to open question 2 decides whether it is also a weekly job)

## 5. Tester (black-box, from the specs only)

- [ ] 5.1 From `eval-harness` "Three schema tiers", "The AdventureWorks dataset" and "Cases on a real schema":
  - the tier and `byTier.real`, and `compare` on an older report;
  - `--dataset adventureworks` offline;
  - `loadSeed` check-only on an empty sandbox (`seed_not_loaded`);
  - the hash refusal on a changed cached file;
  - the container removal after `SIGINT`;
  - the read-only role cannot write (`INSERT` into a table of the schema fails);
  - the flattening counts.

  Only the `test:aw` part downloads. After every run, check `ps` for orphaned `cli.js serve` processes and `docker ps -a` for `pa-evals-aw-*` containers

## 6. The lead: measurement (billed, only with the owner's approval)

- [x] 6.1 Runs, all with `GENERATE_ATTEMPTS=1`, `--execute` through the loader and `--debug-raw` (the raw file is not committed):
  1. **Smoke**: `--case aw-order-count-smoke --repeat 1` on `claude-haiku-5-5`. It must pass, or its failure must be a model miss and not a loader, harness or case bug, before anything else runs.
  2. **Haiku**: `--dataset adventureworks --repeat 5`.
  3. **Sonnet** and **Opus**: the same on `claude-sonnet-5-5` and `claude-opus-5-5`, unless step 2 shows a loader or harness failure (fixed first). There is no pass-rate gate.

  Estimate:
  - Rates in USD per million input / output / cache-read tokens: Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20.
  - Tokens are scaled from the measured `docs/eval-runs/table-selection/rerun` reports. The catalog is about 15 100 characters, between `erp` (10 700, about 5 600 input tokens per run) and `enterprise` (20 000, about 10 000). That gives about 7 500 input tokens, 700 output tokens on Haiku and 370 on Sonnet and Opus, and 4 000 cache-read tokens per run, over 60 runs per model.

  | Run | Input | Output | Cache read | USD |
  | --- | --- | --- | --- | --- |
  | Smoke, Haiku × 1 | 7 500 | 700 | 4 000 | about 0.002 |
  | Haiku, 12 × 5 | 450 000 | 42 000 | 240 000 | about 0.07 |
  | Sonnet, 12 × 5 | 450 000 | 22 000 | 240 000 | about 1.14 |
  | Opus, 12 × 5 | 450 000 | 22 000 | 240 000 | about 2.29 |
  | **All** | | | | **about 3.5** |

  The cap is shared with the prompt-diet change: 35 USD in all for both, set by the owner.
  - Before each run, the lead adds up the running total from `tokens` of every report of both changes.
  - The lead stops and reports when the total reaches 32 USD. Nothing goes above 35 USD.
  - There is no rerun to improve a number.
  - If this change's own runs pass 6 USD (the estimate plus 70 %), the lead stops: something loops or the estimate is wrong.
- [x] 6.2 `docs/eval-runs/real-schema-adventureworks/README.md` and the reports:
  - the pass rates by case and model, and the spend table;
  - `selection.via` per case;
  - which path `aw-headcount-by-department` took (view or tables, read from the raw answers);
  - what the models did on `aw-units-by-category-too-deep`;
  - a root-cause line for each case below 5 of 5.

## 7. Closing (Engineer)

- [ ] 7.1 Archive the change after the owner accepts the measurement; the prompt-diet change and this one rebase "Three schema tiers" on whichever is archived first
- [ ] 7.2 Remove the worktree and the branch of each merged pull request
