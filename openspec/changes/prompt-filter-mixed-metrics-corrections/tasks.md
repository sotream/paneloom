## 1. Prompt (replaces 1.1 and 1.2 of `prompt-filter-mixed-metrics`)

- [x] 1.1 The rule as one line of `sharedRules` in `packages/model/src/prompt.ts`; `promptVersions` to 9 / 7 and `joinPromptVersions` to 10 / 8; the new ids in `PromptId`
- [x] 1.2 Tests: the rule is in the twelve prompts once and names no dataset word (`join-prompt.test.ts`), the ids and versions (`prompt.test.ts`, `join-prompt.test.ts`, the trace tests of generate, edit, chat, evals and backend)
- [x] 1.3 The hash table of `join-prompt.test.ts` re-recorded, deliberately, in its own commit: the rule changes the bytes of every prompt, so all 84 hashes change; this is not a regression
- [x] 1.4 `docs/model.md` (ids, the rule) and `CHANGELOG.md`

## 2. Cases

- [x] 2.1 The five `infra-*` cases, their scripted answers and the `filter_on` checks exist (`packages/evals/cases`, `packages/evals/scripted`); nothing to add; the scripted run passes (`pnpm --filter @paneloom/evals test:integration`)

## 3. Measurement (the owner, with their key; never an agent)

- [ ] 3.1 Before and after on the default setting, the 15 cases of the requirement "The measured acceptance of the rule", `--repeat 5`; `compare ... --min-repeat 5 --current` exits 0
- [ ] 3.2 Before and after with `--no-category-values`, the five `infra-*` cases, `--repeat 5`; the five improve and none ends below 4 of 5
- [ ] 3.3 The record `docs/eval-runs/prompt-filter-mixed-metrics/`

## 4. Closing

- [x] 4.1 `pnpm check` and `pnpm build` pass
