## Why

The eval says little today and nothing enforces it.

- It has 13 cases on two datasets. The hosted model passes about 55 % of the runs (36 of 65 at 5 repeats), so one case moves the rate by 7.7 points and a real change cannot be told from noise.
- The cases cover the easy part of the request space: one KPI, one chart, one table. They do not cover messy columns, requests the data cannot answer, several quantities in one column, or text inside the data that tries to give the model orders.
- The rule in `docs/model.md` says a prompt change needs a measured before and after (at least 5 repeats) and no drop in any case. Pull request #56 changed the prompt and was merged without the measurement, because nothing checks it. Comparing two reports is also done by hand today.

## What Changes

- The case set grows from 13 to 50 cases in ten categories (KPI, trend, comparison, table and ranking, filters, mixed quantities, ambiguous requests, requests the data cannot answer, messy columns, prompt-injection text in data). Every case gets a `category`. The 13 present cases and their two seeds stay unchanged.
- A third seed, `helpdesk`, with deliberately messy data (mixed case, padded text, sentinel values, mixed units, duplicates, text that looks like instructions).
- Five new check types, all pure functions of the outcome like the present ones: `status_in`, `not_uses_column`, `result_row_count`, `text_excludes`, `filter_on_any`.
- `paneloom-eval compare <before-dir> <after-dir>`: prints, per case, the passed runs before and after and exits non-zero when any case drops (the rule in `docs/model.md`). `--across-models` prints the same table for two models, with no verdict.
- The report gets `repeat`, `promptVersions`, per-case `category`, a per-category summary and token counts. All additive; `reportVersion` stays 1 and `compare` reads the old 13-case reports.
- Enforcement: a checkbox in the pull request template and a CI job `eval-gate` that never calls a model. For a change to a prompt file it requires a committed run record (`docs/eval-runs/<slug>/before/report.json` and `after/report.json`), runs `compare` on the two files, and checks that the record matches the code. The hosted run itself is a documented manual step of the owner.
- A cost and time estimate per full run, and a procedure to compare two models on the same cases.

## Capabilities

### Modified Capabilities

- `eval-measurement`: the larger set, the new checks, the `compare` command, the gate.
- `eval-harness`: the `helpdesk` dataset and the report fields.

## Impact

- `packages/evals` (`src/cases.ts`, `src/checks.ts`, `src/schemas.ts`, `src/seed.ts`, `src/report.ts`, `src/run-cli.ts`, new `src/compare.ts`, `cases/`, `scripted/`, `seeds/helpdesk.sql`, tests), `.github/workflows/ci.yaml`, `.github/pull_request_template.md`, `docs/model.md`, `docs/eval-runs/`, `CHANGELOG.md`.
- No change to `packages/model`, the catalog or the app.
- CI cost: one more small job, no database, no model.

## Out of scope

- Any change to a prompt. The first prompt change under this gate is a separate pull request.
- Running the hosted eval. It needs the owner's key; this change only prepares the set, the command and the gate.
- A statistical significance test. The gate uses the counting rule of `docs/model.md`; the design says what that cannot tell.
- Any change to the seeds `crm` and `infra`, and any write path.
