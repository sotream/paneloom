## 1. Package and shared types

- [ ] 1.1 Create `packages/model` (`@paneloom/model`): `package.json` with `@paneloom/catalog` only, scripts, `exports` (`.`, `./testing`), tsconfigs; Dockerfile copies its manifest; update the lockfile (spec `model-package`)
- [ ] 1.2 `ModelError`, `modelErrorCodes`, the provider types, `createProviderRegistry`, `describeEgress`
- [ ] 1.3 `createScriptedProvider` (spec `model-provider`)
- [ ] 1.4 Tests: every scenario of `model-package` and `model-provider`

## 2. Ollama client

- [ ] 2.1 `loadModelConfig` and `formatConfigErrors` (spec `ollama-client`, environment loader)
- [ ] 2.2 `createOllamaProvider`: validation, egress classification, `chat`, `chatStream`, `checkHealth`, error mapping, size cap, no redirects, timeouts and abort
- [ ] 2.3 `startFakeOllama` in the `testing` entry (spec `model-testing`)
- [ ] 2.4 Tests: every scenario of `ollama-client` and of the fake server, over real loopback sockets

## 3. Prompts and parsing

- [ ] 3.1 `describeCatalog` from the generated `catalog.v1.json`; `promptVersions`, `promptLimits`
- [ ] 3.2 `buildPrompt` for the four kinds: system message, data blocks with escaping, samples, budget and cutting, input checks (spec `prompt-builder`)
- [ ] 3.3 `parseModelOutput` (spec `output-parsing`)
- [ ] 3.4 Tests: every scenario of `prompt-builder` and `output-parsing`, including the hostile-value and canary scenarios

## 4. Flows

- [ ] 4.1 `generateDashboard`: input checks, remote opt-in, repair, per-widget judging with the fixed-point step, clarification, errors, cancel and time limits, trace, events (spec `dashboard-generation`)
- [ ] 4.2 `editWidget` (spec `widget-editing`)
- [ ] 4.3 Tests: every scenario of both specs with the scripted provider

## 5. Evals

- [ ] 5.1 Add dependencies on `@paneloom/model`, `@paneloom/data`, `pg` (exact) to `@paneloom/evals`; `seeds/crm.sql` and `seeds/infra.sql` exactly as in the spec; `seedSchemas`
- [ ] 5.2 The 13 case files, `evalCases`, the check types and their evaluation (spec `eval-harness`)
- [ ] 5.3 `runEvals`, `toMarkdown`, the report shape, deterministic mode
- [ ] 5.4 `loadSeed`, `dropSeed`, execute mode with the group 3 adapter, `EvalError`
- [ ] 5.5 The 13 scripted answer files and `scriptedProviderForCase`
- [ ] 5.6 The `paneloom-eval` command line and its `bin` entry
- [ ] 5.7 Tests: unit tests for checks, runner, reports, CLI (including the no-network and fake-Ollama scenarios); integration tests for the seeds, `seedSchemas` against introspection, execute mode, `loadSeed` guards

## 6. Test infrastructure and CI

- [ ] 6.1 `packages/evals/scripts/run-integration.mjs` (container `pa-evals-<hex>`, removed before exit) and its stub-based unit test
- [ ] 6.2 CI: job `evals`; scripted evaluation step in the job `check`; static test of the workflow constraints
- [ ] 6.3 Update the visible group 1 repo test for seven packages, the new edges and the job list

## 7. Documentation and close-out

- [ ] 7.1 `docs/model.md`: contract, Ollama setup, variables, injection posture, egress, error codes, running the evals
- [ ] 7.2 Test that the document contains every error code and variable
- [ ] 7.3 Run `pnpm check`, `pnpm build`, both integration suites; report anything not run
