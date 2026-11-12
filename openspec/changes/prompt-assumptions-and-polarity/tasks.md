## 1. Eval first (its own PR, no prompt change)

- [ ] 1.1 Case tags and the four checks, tests (spec `eval-checks`)
- [ ] 1.2 About 8 tagged cases; scripted run passes
- [ ] 1.3 `docs/model.md` (checks and tags); owner or implementer measures the new baseline (`docs/eval-runs/<slug>/before`)

## 2. Prompt (its own PR, measured)

- [ ] 2.1 System text rules, one example from a fourth domain, prompt versions +1, `packages/model/test/prompt.test.ts` (spec `generation-prompt`)
- [ ] 2.2 `paneloom-eval run` before and after with `--repeat 5`, `compare --min-repeat 5 --require-gain --current`, at most one re-run; commit the record; tick the `Eval:` line; `docs/model.md`, `CHANGELOG.md`
