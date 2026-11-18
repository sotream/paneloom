## 1. Prompt

- [ ] 1.1 The rule in the system text of `packages/model/src/prompt.ts`; `promptVersions` to 3; tests in `prompt.test.ts` (the rule is present, versions are 3, the system text is shared)
- [x] 1.2 `docs/model.md` (version list) and `CHANGELOG.md`

## 2. Measurement

- [ ] 2.1 The owner runs the eval (at least 5 repeats); no case drops against `/tmp/eval-after4` and the five `infra-*` cases improve; record the result in the pull request

## 3. Closing

- [x] 3.1 `pnpm check` and `pnpm build` pass
