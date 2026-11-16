## 1. Prompt

- [ ] 1.1 The rule and the library example in the system text of `packages/model/src/prompt.ts`; `promptVersions` up by one; tests in `prompt.test.ts` (the rule is present in all four prompts, the versions, no dataset word in the rule, the example from a fourth domain)
- [ ] 1.2 The version strings in the model and evals tests, `docs/model.md` (version list), `CHANGELOG.md`

## 2. Measurement (needs the owner's separate yes for the billed run)

- [ ] 2.1 `paneloom-eval run` before (the committed after run of `docs/eval-runs/default-category-values` if it still matches, else a new one) and after, `--repeat 5`, `compare --min-repeat 5 --require-gain --current`, at most one re-run; the run record in `docs/eval-runs/`; the cost in the pull request (cap 4 USD)

## 3. Closing

- [ ] 3.1 `pnpm check` and `pnpm build` pass; the `Eval:` line of the pull request ticked
