## 1. Measurement

- [ ] 1.1 `--provider openai-compatible` and `--repeat <n>` in the eval command; per-case run counts and issue-code counts in the JSON and Markdown report; tests with the scripted provider (no key, no network)
- [ ] 1.2 Run the suite against `gemini-3.5-flash-lite` with `--repeat 5`; put the baseline (pass rate by case, top issue codes) in the pull request

## 2. Retries

- [ ] 2.1 `GENERATE_ATTEMPTS` in `packages/model` and the backend, the retry loop in the generate flow, token and rate accounting, trace; tests with a scripted provider that fails then succeeds
- [ ] 2.2 `deploy/compose.yaml` pass-through, `docs/model.md`, `docs/configuration.md`, `CHANGELOG.md`

## 3. Closing

- [ ] 3.1 `pnpm check` passes and CI is green
