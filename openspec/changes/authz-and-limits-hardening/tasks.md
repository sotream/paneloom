## 1. Tests that reproduce the findings (they fail on `main`)

- [x] 1.1 `test/authz-hardening.test.ts`: M4 (no credential does not count, a locked address is refused before comparing, IPv6 /64, `addressKey`; `test/auth-lock.test.ts`), L16 (nosniff and CSP on JSON, HSTS only for https), M3 (`OIDC_DEFAULT_ROLE` default); `test/roles.test.ts`: L14 (fails closed; every registered route and method has a row); `test/repo.test.ts`: the ConfigMap's `TRUST_PROXY`
- [x] 1.2 `test/authz-hardening.integration.test.ts`: M3 (samples: viewer refused, setting honoured, hidden columns), L13 (the audit row), M5 (cap per actor, cap per source, bounded sessions, one session reused, closed on delete)
- [x] 1.3 `test/source-pools.test.ts`, `test/max-connections.test.ts` (data): the new parts; `test/access.integration.test.ts`, `test/oidc-provider.integration.test.ts`, `test/limits.integration.test.ts`: the old expectations change with the decisions
- [x] 1.4 Frontend: the "No access" screen, the viewer without the samples switch

## 2. Code

- [x] 2.1 `roles.ts` (fail closed, `AccessRole`, `SAMPLES_ROLE`), `api/index.ts` (authenticate first, `presentsCredential`, `no_access`, method stubs), `auth/oidc.ts` (a session for `none`), `config.ts` (defaults and variables)
- [x] 2.2 `limits/address.ts` (`addressKey`), `limits/runs.ts`, `limits/index.ts`, `metrics.ts` labels, run route slots
- [x] 2.3 `api/pools.ts`, `api/access.ts`, `data` adapter `maxConnections`, drop on delete, close on shutdown
- [x] 2.4 Schema samples rule, dashboard delete audit, headers and HSTS (`app.ts`, `lifecycle.ts`)
- [x] 2.5 Frontend: `NoAccess`, the samples switch; `deploy/k8s/configmap.yaml`

## 3. Docs and closing

- [x] 3.1 `docs/security.md`, `docs/install.md`, `docs/configuration.md`, `docs/operations.md`, `docs/api.md`, `docs/threat-model.md`, `CHANGELOG.md` (with the upgrade note)
- [x] 3.2 `pnpm check`, `pnpm build`, the backend integration suite
