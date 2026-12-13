## 1. Compare core (`packages/evals/src/compare.ts`)

- [x] 1.1 Add `compareRecord(before: EvalReport[], after: EvalReport[], rerun: EvalReport[], options)`: group by `model`, refuse (exit 2) on a duplicate case id in one side and model, on a model on one side only, on a before/after pair of one case with different `mode` or `deterministic`, and on `--min-repeat` in any report; run the existing per-model pairing (the body of `compareReports` on the unions) and combine: exit 2 over 1 over 0, one table per model, tolerated drops per model, the overall line summed over models, `--require-gain` and the new-case exception over all models (design 7). Keep `compareReports(before, after, options)` as the one-report case, so its tests stay.
- [x] 1.2 `checkCurrent` per model: `caseIds` of the options become the ids of `evalCases` that are not `offlineOnly`; the union of a model's after reports must hold them; the "unknown prompt version" rule applies to each report (message names its directory), the "at least one `generate@` id" rule to the model's union; re-run reports: unknown ids only.
- [x] 1.3 Re-run per model (design 6): stray case is exit 2; re-run of a model absent from the after reports is exit 2.

## 2. CLI (`packages/evals/src/run-cli.ts`)

- [x] 2.1 `--record <dir>` (reads `<dir>/record.json`: only `before`, `after`, optional `rerun`, arrays of non-empty strings, each path `docs/eval-runs/...` without `..`; unknown key or bad shape is exit 2), repeatable `--before`, `--after`, `--rerun`; positional two-dir form unchanged; the legacy `before/`, `after/` and `rerun/` of a slug keep working through the positional form; mixing forms is exit 2; update `COMPARE_USAGE`; `--out` writes the per-model `compare.md`.

## 3. Tests (`packages/evals/test/compare.test.ts`, `cli.test.ts`, `ci.test.ts`)

- [x] 3.1 compare: three after reports of one model (union passes `--current`); two models with different tiers; a missing tier (exit 2 naming the model); a model only after, and only before (exit 2); an `offlineOnly` id absent and listed in `skipped` (exit 0 path); a report with an unknown prompt version among several (exit 2 names it); a duplicate case id (exit 2); mode differing per case (exit 2); a tolerated drop and a new case across split reports; a drop on one model blocks while the other is clean (exit 1); a re-run per model, and a stray re-run case (exit 2); gain over all models; `--min-repeat` in one report only.
- [x] 3.2 cli: `--record` on a temp record (fixtures with small reports, no real record), bad `record.json`, mixed forms, `--before/--after` by hand, `--out` writes one section per model; the positional form unchanged.
- [x] 3.3 `ci.test.ts`: `eval-gate` still has `compare`, `--min-repeat 5 --require-gain --current`, no `continue-on-error`, no secret but `GITHUB_TOKEN`, no model flag, the description only through `PR_BODY`; it contains `--record` and the base-commit check of the before paths.

## 4. The job (`.github/workflows/ci.yaml`, `eval-gate`)

- [x] 4.1 Replace "The pull request adds a run record" by the lookup of design 11 (record.json, else the legacy pair), with the path pattern, the base-commit check of every before directory and the own-directory check of every after and rerun directory (a short `node -e` reads the JSON; no new tool). Replace "No blocking drop" by `node packages/evals/dist/cli.js compare --record "docs/eval-runs/$slug" --min-repeat 5 --require-gain --current` (legacy: the two-directory form with `--rerun`).

## 5. Documents

- [x] 5.1 `docs/model.md`: "Comparing two reports" (the new options and rules), "Changing a prompt" (split runs: the `full-{h,s}-{s,n,aw}` layout and `record.json`; the before is the directories of the last record), the layout paragraph and the `eval-gate` paragraph; `.github/pull_request_template.md` Eval line ("a record.json or a before and after"); `CHANGELOG.md`.

## 6. Verification (local only)

- [x] 6.1 `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; `pnpm -r typecheck`, `pnpm lint`, `pnpm --filter @paneloom/evals test`; `actionlint .github/workflows/ci.yaml` if installed; `paneloom-eval compare --record` on a fixture record in a temp directory. No model call, no billed run, no file under `docs/eval-runs/` changed.
- [x] 6.2 Note in the pull request: the job `eval-gate` is not run on GitHub until the repository is public (no Actions runs now); it is checked by the workflow test and the local commands only.
- [x] 6.3 Storybook is untouched (no UI); the tester's black-box suite step: the tester writes checks for the new scenarios from this spec after the implementation is merged.

## 7. Closing

- [ ] 7.1 Remove the worktree and branch after merge.
