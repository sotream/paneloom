## 1. Cases and checks

- [ ] 1.1 `category` on `EvalCase`, validated against the ten names; add it to the 13 present case files (values in the design); `caseIds` lists 50 ids
- [ ] 1.2 The five new check types in `checks.ts` and `checkTypes`, each with a passing and a failing unit test; an unknown type still fails
- [ ] 1.3 `helpdesk` seed (`seeds/helpdesk.sql`), its schema in `schemas.ts`, `loadSeed` and the execute path; the dataset type is `crm | infra | helpdesk`; integration test that the seed loads and the messy values are present
- [ ] 1.3a `includeSamples` on a case: sample values in the schema given to the model, within the limits of `docs/model.md`; test that injected text stays inside the escaped `<schema>` block
- [ ] 1.4 The 37 new case files with the prompts and checks in the design; expected numbers are computed from the seed by a query and written in the case, never taken from a model answer
- [ ] 1.5 One stored scripted answer per new case; the scripted run passes 50 of 50, and a test per category feeds a deliberately wrong answer and sees the case fail

## 2. Report and compare

- [ ] 2.1 Report fields `repeat`, `promptVersions`, per-case `category` and `tokens`, `byCategory`, `byDataset.helpdesk`; the Markdown report shows the category; old 13-case reports still parse
- [ ] 2.2 `src/compare.ts` and the command `paneloom-eval compare <before-dir> <after-dir>` with `--out`, `--min-repeat`, `--require-gain`, `--across-models`; exit codes 0, 1, 2 as in the spec; a test per scenario
- [ ] 2.3 `paneloom-eval run` keeps its exit codes; the usage text lists `compare`

## 3. Gate

- [ ] 3.1 `.github/pull_request_template.md`: the eval checkbox
- [ ] 3.2 CI job `eval-gate` as in the design; no secret, no network, no model; extend `packages/evals/test/ci.test.ts` so the job exists, calls `compare` and uses no `secrets.` other than `GITHUB_TOKEN`
- [ ] 3.3 `docs/model.md`: the run record layout, the manual steps of the owner, the model comparison procedure and the cost estimate; update "Running the evals" (50 cases, three datasets)

## 4. Measure and close

- [ ] 4.1 Owner step (needs the key): run the 50 cases at `--repeat 5` on the hosted model at the commit before #56 and at #56, commit both under `docs/eval-runs/`, and read the `compare` output (see the design)
- [ ] 4.2 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; the scripted run passes 50 of 50
