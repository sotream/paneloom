## 1. Model (L8)

- [x] 1.1 Test `loadModelConfig` and `createOllamaProvider` first (fail on main), then `isPlainHttpToRemote` in `ollama.ts`, the check in `config.ts` and the provider

## 2. Data layer (L5)

- [x] 2.1 `packages/data/test/stalled.integration.test.ts` with a proxy that goes silent (fails on main: pending forever)
- [x] 2.2 `connection.ts`: hard deadline in `withTransaction`, abort grace, bounded rollback and cancel, `destroySocket`, keepalive; `adapter.ts`: bounded connect check

## 3. Backend

- [x] 3.1 L4: fixtures with a role per write privilege, a create-only role, server-file roles and the superuser, test in `api.integration.test.ts` (fails on main: `201`), `roleCanChangeData` and `roleCanCreate` in `describeSession` (test in `packages/data`), `assertReadOnlyRole` in `sources.ts` (refuse, or `warnings`); the Connect form sentence, the row Notice and their tests
- [x] 3.2 L5: `run-deadline.integration.test.ts` (fails on main: no answer), `withRunDeadline` in `dashboards.ts`
- [x] 3.3 L11: tests in `limits.integration.test.ts` and `budgets.integration.test.ts` (concurrency, a failed call, fail closed, off means untouched), `reserve` and `settle` in `limits/budget.ts`, the callers in `generate.ts` and `chat.ts`, `budget_unavailable`

## 4. CI and config (L15, L17)

- [x] 4.1 `repo.test.ts`: tests for the credentials of every workflow and for `minimumReleaseAge` and the cooldown (fail on main)
- [x] 4.2 `ci.yaml` (every checkout, the two later fetches), `pnpm-workspace.yaml`, `dependabot.yml`

## 5. Docs and closing

- [x] 5.1 `docs/security.md`, `docs/threat-model.md`, `docs/operations.md`, `docs/data-sources.md`, `docs/model.md`, `docs/ci-gates.md`, `docs/api.md`, `docs/release-checklist.md` (backlog L6, L12), `CHANGELOG.md`
- [x] 5.2 `pnpm check`, `pnpm build`, the data and backend integration tests through the shared gate
