## 1. Rate limits

- [ ] 1.1 `src/limits/window.ts` (sliding window), client address resolution with `TRUST_PROXY`, the hook before body parsing, config variables, `ENV_VARS` and `docs/configuration.md` (spec `rate-limits`)
- [ ] 1.2 Failed-authentication limit, before the credential comparison (spec `rate-limits`)

## 2. Budgets

- [ ] 2.1 Migration `0004_usage.sql`, `src/limits/budget.ts` (atomic bucket increment, window sum, cleanup) (spec `budgets`)
- [ ] 2.2 Wire the source query budget into runs and the model token budget into generate and edit, audit `rejected` (spec `budgets`)

## 3. Metrics and tracing

- [ ] 3.1 `src/metrics.ts`, the listener on `METRICS_PORT`, series and label rules, a cardinality test (spec `metrics`)
- [ ] 3.2 `traceparent` parse, log field, audit `traceId`, response header, forward to the model host (spec `tracing`)

## 4. App and docs

- [ ] 4.1 Frontend: fixed sentence for `429` (spec `rate-limits`)
- [ ] 4.2 `docs/operations.md` (metrics, alert examples, budgets), `docs/security.md`, `docs/configuration.md`, `docs/threat-model.md` rows and "Not covered", `deploy/` manifests and Compose (metrics port internal only), `docs/release-checklist.md`, `CHANGELOG.md`

## 5. Closing

- [ ] 5.1 `pnpm check`, the integration run and the Compose smoke test pass; CI is green
