## Why

CI has not run on `main` since the GitHub Actions minutes reset, so everything since was verified on the owner's machine. Three gaps showed up:

- Branch protection is not set, so a pull request that nobody had verified was merged. The repository has no list of which CI jobs must pass.
- The integration tests (`pnpm test:integration`, they need `TEST_DATABASE_URL`) are not part of `pnpm check`. In CI they run in the job `integration`, but only when the change touches server code, and nothing makes that job mandatory.
- The documents promise a backup, a forward-only upgrade and metrics, but nothing proves that a restore works or that a store written by the previous version still opens after an upgrade, and nothing says what to alert on. There is no gate that says "this is ready for production".

## What Changes

- A required-checks list taken from `.github/workflows/ci.yaml` (the job ids are the check names) and the exact steps the owner takes in GitHub settings. The change only documents them; no setting is changed by an agent.
- `integration` is a required check, and the scope rule that skips it is tightened where it hides a test (`deploy/postgres-init/` is read by `compose-init.integration.test.ts` but does not match the `server` paths). A test keeps the documented list equal to the job ids in `ci.yaml`.
- Backup and restore of the internal store: a documented procedure that covers the pieces a plain `pg_dump` of one database misses, and `scripts/restore-test.sh`, a restore test against a throwaway PostgreSQL that runs in CI as the job `restore`.
- An upgrade test: a store dump written by the previous version (migrations and dashboards at version 1) is restored, migrated and read by the current build. It runs in the `integration` job. A rule makes every new migration or dashboard version add a new fixture.
- Monitoring: the metrics that exist, listed from `packages/backend/src/metrics.ts`, a rules file `deploy/monitoring/paneloom.rules.yaml` checked by `promtool`, and a runbook that works with `curl`, `psql` and logs, without Grafana.
- A go-live checklist, `docs/go-live.md`, with the readiness gates and the evidence each one needs.

## Capabilities

### New Capabilities

- `ci-gates`: required checks, owner steps, integration as a required job, scope rule, list kept true by a test.
- `store-backup-restore`: backup procedure and a tested restore.
- `upgrade-test`: a store from the previous version is migrated and read.
- `monitoring-alerts`: metrics, alert rules, runbook.
- `go-live-checklist`: readiness gates.

## Impact

- `.github/workflows/ci.yaml` (scope rule, job `restore`, a `promtool` step), `scripts/restore-test.sh`, `packages/backend/test` (upgrade test, fixtures, docs tests), `deploy/monitoring/`, `docs/operations.md`, `docs/upgrade.md`, `docs/release-checklist.md`, `CONTRIBUTING.md`, the new `docs/go-live.md`, `CHANGELOG.md`.
- CI minutes grow by one job (`restore`, a few minutes, gated by `scope`).

## Out of scope

- Changing any GitHub setting: branch protection, secret scanning, Dependabot alerts, visibility. Owner steps only.
- Point-in-time recovery, WAL archiving, a backup scheduler, off-site storage: the operator's platform owns these. The spec says what to back up and how to prove a restore.
- Re-encryption of credentials after a `SECRET_KEY` change (still no tool; see `docs/operations.md`).
- Grafana dashboards, an Alertmanager setup, tracing exporters, a metric for backup age.
- Running the measured eval (needs the owner's key); the checklist only names it as a gate.
- Signed images and a release pipeline (`docs/release-checklist.md`, "open: later").
