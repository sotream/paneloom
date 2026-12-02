## Why

The owner decided to move the internal PostgreSQL of the Compose quick start (the store) from 18 to 19. Dependabot PR #771 changes one line of `deploy/compose.yaml` (`postgres:18-alpine` to `postgres:19-alpine`, new digest). Merged alone, that line would hurt every existing Compose install:

- The volume `pgdata` is mounted at `/var/lib/postgresql`, and since 18 the official image keeps its cluster in a versioned directory below it (`18/docker`, then `19/docker`). The 19 stack does not read `18/docker`. The current official 19 entrypoint itself refuses to initialise when it finds another major's cluster below `/var/lib/postgresql` (it exits with its own long message about `pg_upgrade`), so the stack fails rather than starting empty; the volume is never silently replaced. That message does not say what to do for a Paneloom install, and an image whose entrypoint does not check would start empty (new roles, empty schema, no sources, dashboards or datasets, and no error).
- The docs test requires `docs/support.md` to name the PostgreSQL major of `deploy/compose.yaml` and the CI file to use the same tag, so #771 alone fails CI. The CI, `scripts/smoke-image.sh`, `scripts/restore-test.sh` and `compose-init.integration.test.ts` pin 18 by hand (Dependabot does not read them).

## What Changes

- **Refuse to start on an older store.** The `postgres` service of `deploy/compose.yaml` checks the volume before the server starts, so that the message is the one of Paneloom and does not depend on what the image does. When the volume holds a cluster of another major and no 19 cluster, it exits non-zero with a message that names the old version and `deploy/README.md` "Upgrading the store from PostgreSQL 18 to 19". It writes nothing to the volume, and the app does not start. An empty volume and a 19 volume start as before.
- **One documented upgrade path: `scripts/upgrade-store.sh`** (dump and restore with the official images only; Docker Engine 26 or newer, checked first). It stops the stack, dumps the store with the 18 image into a backup directory on the host, checks the dump, creates the 19 cluster beside the 18 one in the same volume as a new install would, restores into it and compares row counts. The 18 directory is never changed or removed by the script, so the dump and the untouched 18 directory are two independent backups and the way back.
- **Rollback** is documented: before cleanup, start the previous Compose file on the same volume and the 18 cluster is served as it was at the upgrade; after cleanup, restore the dump (`docs/operations.md`). Removing the old directory is a separate, documented command that the operator runs. Nothing deletes it automatically.
- **PostgreSQL 19 everywhere the repository pins the store:** `deploy/compose.yaml` (the change of #771), `.github/workflows/ci.yaml` (`POSTGRES_IMAGE` and the `integration` service), `scripts/smoke-image.sh`, `scripts/restore-test.sh`, `packages/backend/test/compose-init.integration.test.ts`, `docs/support.md` and the README badge. The minimum for the store stays PostgreSQL 16 (`internal-store`, `docs/install.md`, `docs/deploy-guide.md`).
- **Dependabot** ignores major updates of `postgres` in `/deploy`, so the next major comes through a change like this one and not as a one-line pull request. Digest and minor updates still come.
- **Docs and release notes:** `deploy/README.md` (the new upgrade section; the 17 to 18 section kept for older volumes), `docs/upgrade.md` (a section on the major of the Compose store), `CHANGELOG.md` (an entry marked breaking for Compose installs), and the release notes of the first release that contains it.
- **Tests:** `scripts/upgrade-store-test.sh` and a CI job `store-upgrade` upgrade a real 18 volume written through the service to 19, check the refusal, the data, the credentials, the CSV sandbox and the rollback, and run under `act` too.

Not changed: user data sources. Paneloom is read-only toward them (spec section 6), and their supported and minimum versions (PostgreSQL, MySQL, MariaDB) are their own matter. Only the version that CI runs for its PostgreSQL test sources moves with the CI image, as `docs/support.md` already says. The Kubernetes and ECS examples ship no PostgreSQL: their store is the operator's, and any major from 16 up keeps working.

## Capabilities

### New Capabilities

- `store-major-upgrade`: the check of the store's major at start, the upgrade script, rollback and cleanup, the docs and release notes, the pinned versions, the Dependabot rule and the upgrade test.

### Modified Capabilities

None. `deploy-examples` "Compose quick start" asks for "PostgreSQL 16 or newer, pinned by digest" and stays true. `support-policy` reads the version from the repository. `compose-quickstart` "Compose smoke test" keeps working on a fresh volume (covered by a scenario in the new capability).

## Impact

- `deploy/compose.yaml`, a new `deploy/postgres-start/check-store.sh`, `deploy/README.md`
- `scripts/upgrade-store.sh`, `scripts/upgrade-store-test.sh`, `scripts/smoke-image.sh`, `scripts/restore-test.sh`
- `.github/workflows/ci.yaml` (image pins, the job `store-upgrade`, the scope rules), `.github/dependabot.yml`
- `packages/backend/test/compose-init.integration.test.ts`, `packages/backend/test/docs.test.ts` (one more check)
- `docs/upgrade.md`, `docs/support.md`, `README.md` (badge), `CHANGELOG.md`
- No change to the application code, its SQL or its migrations, and no new image. PR #771 is replaced by the implementation pull request.

## Owner decisions (2 Dec 2026)

Approved with the defaults of design.md: #771 is closed once the implementation is merged (no agent comment); CI and script images match Compose by major only; the one step that creates `19/` may run as root with the capabilities the `postgres` service already has; CI keeps no PostgreSQL 18 test data source.
