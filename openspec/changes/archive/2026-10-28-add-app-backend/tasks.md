## 1. Config, wiring, migration

- [ ] 1.1 Add the six variables, secret handling, model variable validation and the sandbox-not-store check to the config loader; update `docs/configuration.md` (spec `app-config`)
- [ ] 1.2 Add `workspace:*` dependencies on catalog, data and model; update the lockfile and the manifests copied by the Dockerfile
- [ ] 1.3 Migration `0002`: sources, dashboards, dashboard versions, settings, audit entries
- [ ] 1.4 Update Compose and manifest examples to take `AUTH_TOKEN` and `SECRET_KEY` from secrets
- [ ] 1.5 Tests: every scenario of `app-config`

## 2. Auth, secrets, error format

- [ ] 2.1 Bearer token hook, 404 for unknown `/api/` paths, 405 handling (spec `auth`)
- [ ] 2.2 `encryptSecret` and `decryptSecret` with AAD (spec `secrets`)
- [ ] 2.3 JSON body rules, closed error codes, opaque 500 (spec `api-contract`)
- [ ] 2.4 Tests: `auth`, `secrets`, the shape scenarios of `api-contract`

## 3. Sources and settings

- [ ] 3.1 Register, list, get, delete postgres sources; schema endpoint (spec `sources-api`)
- [ ] 3.2 CSV upload through `loadCsv` with limit and cleanup on failure; `csv_disabled`
- [ ] 3.3 Settings get and put with the egress description
- [ ] 3.4 Tests: every scenario of `sources-api`, with the test container

## 4. Dashboards and runs

- [ ] 4.1 Create, read, list, save with `baseVersion`, versions, revert, delete (spec `dashboards-api`)
- [ ] 4.2 Run endpoint: compile, execute with limits, cancel on close, timeout mapping
- [ ] 4.3 Tests: every scenario of `dashboards-api`

## 5. Generation, edit, audit

- [ ] 5.1 `POST /generate` and the edit endpoint on top of `generateDashboard` and `editWidget`; settings-driven samples; cancel on close (spec `generation-api`)
- [ ] 5.2 Audit entries and `GET /runs` with paging and filters (spec `audit-log`)
- [ ] 5.3 Tests: every scenario of both specs, with the fake Ollama and the test container

## 6. Contract and docs

- [ ] 6.1 The OpenAPI object and the route-versus-document test; `docs/api.md` (spec `api-contract`)
- [ ] 6.2 Shutdown and readiness scenarios of `api-contract`
- [ ] 6.3 CI: confirm the `integration` job runs the new backend integration tests; no new job

## 7. Closing

- [ ] 7.1 `pnpm check` and the integration run pass locally; CI is green
- [ ] 7.2 Record the group in the progress table of `docs/spec.md` only if the owner asks
