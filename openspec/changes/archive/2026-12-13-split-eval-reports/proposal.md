## Why

`paneloom-eval compare --current` and the CI job `eval-gate` assume one before report and one after report that each hold every case id of the checkout, in `docs/eval-runs/<slug>/before` and `after`. Our real billed records are not shaped like that. The last ones (`value-rules-in-prompt`, `widget-rows-name-once`) hold six reports each: `full-{h,s}-{s,n,aw}`, one per model (Haiku, Sonnet) and tier group (`s` the simple and shop tiers, `n` the erp and enterprise tiers in execute mode, `aw` AdventureWorks), and the "before" is the set of directories of another record. The `offlineOnly` cases are never in a billed report (they are listed in `skipped`). So the gate, as specified, can never pass on a real prompt change: the owner deferred making it work until after 1 December, and CI is on hold until the repository is public, so the fix is specified and built now and first run then.

## What Changes

- `compare` accepts several before and several after reports (and several re-run reports), groups them by `model`, takes the union of the cases of each side per model and compares per model. Reports for different tiers need no tier name: the union is by case id.
- `--current` requires, for each model in the record, every case id of the checkout that is not `offlineOnly`, and the prompt versions of every after report to be ones the built package has.
- A record names its before and its after in `docs/eval-runs/<slug>/record.json`: `{ "before": [dirs], "after": [dirs], "rerun": [dirs]? }`. `compare --record <dir>` reads it. The old layout (`before/`, `after/`, optional `rerun/`) stays valid as a one-report record.
- `eval-gate` finds the record the pull request adds, checks that its before directories already exist on the base commit and its after directories are the pull request's own, and runs `compare --record`.
- Unchanged: `--min-repeat 5`, `--require-gain`, `--rerun`, the tolerance, the new-case rule, the exit codes, no model call, no secret but `GITHUB_TOKEN`.

## Capabilities

### Modified Capabilities

- `eval-measurement`: "Compare is tied to the code" and "The eval gate" are modified; "Compare split reports" and "A run record names its before" are added.

## Impact

- `packages/evals/src/compare.ts`, `packages/evals/src/run-cli.ts` and their tests; `.github/workflows/ci.yaml` (`eval-gate`) and `packages/evals/test/ci.test.ts`; `docs/model.md` ("Comparing two reports", "Changing a prompt", record layout); `.github/pull_request_template.md` (the `Eval:` line); `CHANGELOG.md`.
- No billed run, no prompt change and no committed record is edited. The job is not run on GitHub until the repository is public (no Actions runs now); the owner may run `compare --record` locally on `value-rules-in-prompt` after adding its `record.json` in a separate pull request.

## Out of scope

- Changing the tolerance, the one re-run, `--require-gain` per case, or what counts as a drop.
- Running or scoring a model, rescoring an old record, a CI run of the gate.
- Merging reports of one model into one file on disk.
