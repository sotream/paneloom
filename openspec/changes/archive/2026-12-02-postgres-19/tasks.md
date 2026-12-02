Spec first. One commit per task, with no AI attribution. The implementation pull request carries the Compose bump of #771.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, delta (spec only)

## 2. Pins and docs of the version

- [x] 2.1 `deploy/compose.yaml`: `postgres:19-alpine@sha256:…` (the digest of #771). `.github/workflows/ci.yaml` (`POSTGRES_IMAGE`, the `integration` service), `scripts/smoke-image.sh`, `scripts/restore-test.sh`, `compose-init.integration.test.ts`: `postgres:19-alpine` by digest
- [x] 2.2 `docs/support.md` (PostgreSQL 19), `README.md` badge, `docs/release-checklist.md` Dependabot row if its list of hand-bumped pins changes
- [x] 2.3 `.github/dependabot.yml`: ignore `postgres` majors in `/deploy`, with the comment
- [x] 2.4 Run the `integration` and `data` suites on 19 (scoped tiers per the usual rule; the full suite once on `main`); fix anything that fails as a bug, without raising the store minimum of 16

## 3. Check at start

- [x] 3.1 `deploy/postgres-start/check-store.sh` and the `postgres` service's `entrypoint`, `command` and read-only mount; the accepted major in one place
- [x] 3.2 `docs.test.ts`: the accepted major equals the Compose tag; the message names the README section
- [x] 3.3 `scripts/smoke-compose.sh` passes on a fresh volume

## 4. Upgrade script

- [x] 4.1 `scripts/upgrade-store.sh`: preconditions, backup, shape check, new cluster, restore, counts, finish, failure path; hardening of every container it starts; no password in output
- [x] 4.2 `deploy/README.md` section "Upgrading the store from PostgreSQL 18 to 19" (backup, space, run, check, both rollbacks, cleanup, manual path), the 17 to 18 section kept; `docs/upgrade.md` section; `CHANGELOG.md` breaking entry

## 5. Upgrade test

- [x] 5.1 `scripts/upgrade-store-test.sh` with every check of "The upgrade is tested on a real volume"; cleanup of its own project only; check `ps` for orphaned `cli.js serve` processes after a run
- [x] 5.2 CI job `store-upgrade` and its scope rule (passed in CI run 46883288147, 2 Dec; the `act` run was replaced by that CI run)

## 6. Tests (tester agent, from the specs only)

- [x] 6.1 Black-box tests of the scenarios of `store-major-upgrade` that the scripts do not already cover (the refusal message, the refusals before change, secrets out of the output)
