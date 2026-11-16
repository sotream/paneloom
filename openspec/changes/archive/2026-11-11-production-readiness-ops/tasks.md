## 1. Required checks

- [x] 1.1 `docs/ci-gates.md` (or a section of `CONTRIBUTING.md`): the required list and the owner steps of the design; a docs test reads the job ids of `.github/workflows/ci.yaml` and fails when the list and the workflow differ
- [x] 1.2 `scope`: add `^deploy/postgres-init/` to the `server` paths (it feeds `compose-init.integration.test.ts`); test the rule on sample file lists
- [x] 1.3 `docs/release-checklist.md`: "Branch protection on" points to the owner steps and stays `open: owner` until the owner confirms it

## 2. Backup and restore

- [x] 2.1 `docs/operations.md`: backup section rewritten (what to back up, roles, key, restore into a new database, never `--clean` over a live one)
- [x] 2.2 `scripts/restore-test.sh`: throwaway PostgreSQL, store with fixture rows, dump, restore into an empty database, start the service, check; removes only its own containers
- [x] 2.3 CI job `restore` (gated by `scope`) and a test of the script's failure paths, like `scripts/test-smoke-image.sh`

## 3. Upgrade test

- [x] 3.1 Fixture: a dump of a store written by the previous version, with dashboards at version 1 and several saved versions; its provenance in a README next to it
- [x] 3.2 Integration test: restore the dump, `paneloom migrate`, serve, read, run, save, revert; the stored version 1 rows stay as they were
- [x] 3.3 Rule in `CONTRIBUTING.md` and a test: a new file in `packages/backend/migrations` or a new `DASHBOARD_VERSION` needs a new fixture generation

## 4. Monitoring

- [x] 4.1 `deploy/monitoring/paneloom.rules.yaml` with the rules of the spec; `promtool check rules` in CI from a digest-pinned image
- [x] 4.2 A test that every `paneloom_` series in the rules file is rendered by `packages/backend/src/metrics.ts`
- [x] 4.3 `docs/operations.md`: metrics table and a runbook entry per alert

## 5. Go-live

- [x] 5.1 `docs/go-live.md` with the gates and evidence; link it from `docs/release-checklist.md` and the README
- [x] 5.2 `CHANGELOG.md`; `pnpm check`, `pnpm build` and the integration tests pass
