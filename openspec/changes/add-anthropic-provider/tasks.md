## 1. Provider

- [ ] 1.1 `@anthropic-ai/sdk` pinned exactly (reason in the PR); `anthropic` provider, request shape, answer reading, usage (spec `model-provider`)
- [ ] 1.2 Config, key handling, refusal of `ANTHROPIC_*` by other providers; backend config; `deploy/compose.yaml`
- [ ] 1.3 Error mapping, refusal, `max_tokens`; egress and the Settings view
- [ ] 1.4 Tests with a fake `fetch`, no network: request body, key from a file, errors, refusal, max_tokens, thinking blocks, egress

## 2. Eval and docs

- [ ] 2.1 `paneloom-eval run --provider anthropic`; cache reads in the report
- [ ] 2.2 `docs/model.md` (provider, procedure, cost table, ignored `temperature`), `docs/configuration.md`, `docs/security.md`, `CHANGELOG.md`
- [ ] 2.3 `pnpm check`, `pnpm test:integration`, eval unit tests
