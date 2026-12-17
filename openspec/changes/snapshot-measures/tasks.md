Spec first. The owner's approval of the prompt line, the output schema change and the budget comes before any code (design, open questions 1 and 2). Each group is one commit on its own branch, one pull request, squash merged, in this order.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run in groups 1 to 4. Offline tests use the scripted provider and a throwaway local database bound to 127.0.0.1. The billed run is group 5.
- Never cut existing prompt wording for room: the size bound moves.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; `pnpm -r typecheck` before every merge.
- Stop every service you started and check `ps` for an orphan `cli.js serve` under your worktree.

## 1. Contract and compiler

- [ ] 1.1 `packages/catalog`: `sum_last` with `dateField` in the measure schema, the validator rules, the JSON schema export, `describeQuery` and `readableQueryDetails` (`query-details`).
- [ ] 1.2 `packages/data`: compile for Postgres and MySQL, the SQL check's nested form, display SQL, the window-function gate; conformance and injection tests on both dialects (`query-compiler`).
- [ ] 1.3 Docs: `docs/catalog.md`, `docs/data-sources.md`.

## 2. Run facts and canvas

- [ ] 2.1 `packages/backend`: `partialBuckets` for a KpiCard (`widget-run`).
- [ ] 2.2 `packages/frontend`, `packages/design-system`: the KPI takes the last complete bucket, the hollow dashed end of the Sparkline, the note; stories and a11y checks (`kpi-card`).

## 3. Model

- [ ] 3.1 `packages/model`: the line in all eight tables, `PromptId`, the hashes, the moved bounds, `docs/model.md` (`model-prompt`, `prompt-builder`). Needs the owner's OK of the wording first.

## 4. Evals (offline)

- [ ] 4.1 `packages/evals`: the seed `saas-daily`, 12 cases and scripted files, the four checks; the offline run passes all and the cases of other seeds are byte-identical in their prompts except for the new line.
- [ ] 4.2 `CHANGELOG.md`.

## 5. Full eval run (billed; gated: owner runs or approves it)

- [ ] 5.1 Owner runs or approves the billed eval, after groups 1 to 4 are merged: one full run, Haiku 5.5 and Sonnet 5.5, all tiers, `--repeat 5`, `--execute`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. About 6.5 USD (result run about 6.3, baseline of the 12 new cases about 0.4), ceiling 8 USD. Never started by an implementer, never automatic.
- [ ] 5.2 `paneloom-eval compare --min-repeat 5 --require-gain --current` against the last record and the baseline of the new cases; no case below its baseline; the overall rate not lower.
- [ ] 5.3 A root cause for every failed run: fix the case, the code or the prompt text; a prompt text change after the first run needs a new full run and a new budget OK. Commit the record under `docs/eval-runs/snapshot-measures/`.

## 6. Checks and tester

- [ ] 6.1 `pnpm -r typecheck`, `pnpm lint`, unit and integration tests, storybook build.
- [ ] 6.2 Tester (black-box, from `specs/` only): the daily MRR table of `query-compiler` on both databases, the KPI scenarios in the browser with `A11Y_BROWSER`; free runs only.

## 7. After merge

- [ ] 7.1 Remove the worktree and the branch once the pull requests are merged.
