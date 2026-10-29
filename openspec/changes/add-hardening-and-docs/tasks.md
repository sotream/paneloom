## 1. Threat model and checks

- [ ] 1.1 `docs/threat-model.md` (assets, boundaries, threat table with evidence, "Not covered") (spec `threat-model`)
- [ ] 1.2 `packages/backend/test/docs.test.ts`: threat table rows and evidence paths, links, references, no secret shapes, no designer contacts (specs `threat-model`, `project-docs`)

## 2. Compose

- [ ] 2.1 `deploy/compose.yaml` (model host, sandbox URLs, profile `ollama`), `deploy/postgres-init/` script, `deploy/README.md` (spec `compose-quickstart`)
- [ ] 2.2 `scripts/smoke-compose.sh`, CI job `compose`, and a test of the init script's roles against a PostgreSQL container

## 3. Docs

- [ ] 3.1 README, `docs/install.md`, `docs/security.md`, `docs/operations.md`, `docs/upgrade.md`, `docs/extending.md`, `docs/README.md`, `CHANGELOG.md` (spec `project-docs`)

## 4. Community and release

- [ ] 4.1 `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue forms and pull request template (spec `community-files`)
- [ ] 4.2 `scripts/scan-secrets.sh`, allow list, its test, CI `audit` step; `docs/release-checklist.md` (spec `release-readiness`)

## 5. Closing

- [ ] 5.1 `pnpm check`, the integration run and the Compose smoke test pass locally; CI is green
