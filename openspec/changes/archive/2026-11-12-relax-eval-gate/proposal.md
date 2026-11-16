## Why

`docs/model.md` ("The rule is strict, with one re-run") blocks a prompt change when any case drops, however small the drop. At 5 repeats and 58 cases, a model that is not deterministic drops some case by chance almost every time: the record of `decline-forecast-requests` (`docs/eval-runs/decline-forecast`) has a target case going from 0/5 to 5/5 and no unanswerable case lost, yet it is "not accepted" because of one-run falls (5/5 to 4/5) and a case that was already at 1/5. The owner approved relaxing the rule for exactly these two shapes and for nothing else.

## What Changes

- `paneloom-eval compare` tolerates a dropped case when either (a) its pass count falls by exactly one run at the same repeat (5/5 to 4/5, 3/5 to 2/5), or (b) the case was at most 1 of 5 before (a fraction of at most 0.2). Any other drop still blocks. The one re-run, `--require-gain`, `--min-repeat` and `--current` stay as they are.
- A tolerated drop is printed apart from the blocking ones, in the text output and in `compare.md`, with its reason, so the owner reads every tolerated drop.
- `docs/model.md` is updated: the rule heading and text, "Changing a prompt", and the compare description. The pull request template wording and the CI step name follow.
- No committed run record is touched.

## Capabilities

### Modified Capabilities

- `eval-measurement` (see `grow-eval-set-and-gate`): the compare rule.

## Impact

- `packages/evals/src/compare.ts` and its tests (`packages/evals/test/compare.test.ts`, the CLI test for the output), `docs/model.md`, `.github/pull_request_template.md` (the `Eval:` line says "no dropped case"), `.github/workflows/ci.yaml` (the step name "No case drops" and its comment), `CHANGELOG.md`.
- This changes the gate, not a prompt, so no billed run and no run record is needed. The existing records are not re-scored; whether an old record would now pass is only a matter of running `compare` on it, which the owner may do.

## Out of scope

- Any other relaxation: a drop of two runs, a drop of a case at 2 of 5 or more, a case removed from the set, a missing case, a different `--min-repeat`.
- Changing what `--require-gain` means.
- A second re-run.
