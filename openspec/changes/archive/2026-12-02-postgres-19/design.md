## Context

- `deploy/compose.yaml` runs `postgres:18-alpine@sha256:123b…` (before this change) with the named volume `pgdata` at `/var/lib/postgresql`. From 18 on, the official image sets `PGDATA=/var/lib/postgresql/<major>/docker`, a layout made so that two majors can sit side by side in one volume. `deploy/postgres-init/01-sandbox.sh` creates the CSV sandbox database and its two roles, and only on an empty cluster.
- The store holds the application database `paneloom` (sources with encrypted credentials, dashboards and their versions, settings, audit, jobs, people, grants, `schema_migrations`), the sandbox database `paneloom_sandbox` (CSV datasets, owned by `paneloom_sandbox_writer`, read by `paneloom_sandbox_reader`), and the three roles. `SECRET_KEY` is outside the store and does not change.
- The Kubernetes and ECS examples use an external store (`DATABASE_URL`), so they are not affected.
- The application SQL and the 21 migrations use plain DDL and DML, `hashtextextended` advisory locks and no extension. Nothing in them depends on the major, and the store minimum stays 16. The upgrade fixtures are plain SQL dumps made by `pg_dump` 16.9 (`postgres:16.9` only appears in the fixture README, as the tool that made them), and `upgrade*.integration.test.ts` loads them into whatever server CI runs. Loading them into 19 is how the change shows that the migrations still apply.
- CI, `scripts/smoke-image.sh`, `scripts/restore-test.sh` and `compose-init.integration.test.ts` pin `postgres:18-alpine@sha256:10a5…`, a different 18 digest from Compose, bumped by hand (`docs/release-checklist.md`, Dependabot row). `docs.test.ts` ties the major of Compose, CI and `docs/support.md` together.

## Goals / Non-Goals

**Goals:** an existing Compose install never starts empty on a newer major (the official 19 entrypoint refuses an 18 volume by itself; the check gives the clear message and does not rely on it); one tested way from 18 to 19 that keeps every row, credential, role and CSV dataset; a backup made before anything changes; a way back; images non-root where we control the user, read-only root filesystem, pinned by digest, and no new image to build or maintain.

**Non-Goals:** upgrading external stores (the operator's PostgreSQL); a general `N to N+1` tool (each major gets its own change); changing supported or minimum versions of user data sources; changing application SQL or migrations; upgrading volumes older than 18 (the existing 17 to 18 section stays as it is).

## Decisions

### 1. The upgrade path: dump and restore with the official images (recommended)

Three options were compared.

| | A. `pg_upgrade` in a one-shot container | B. Dump and restore by a script (chosen) | C. Keep 18 for old volumes, 19 for new |
|---|---|---|---|
| Image | Needs one image with both 18 and 19 binaries. The official images carry one major each. Options are a third-party image (for example `tianon/postgres-upgrade`, Debian, `postgres` is uid 999 while our Alpine volume is owned by uid 70) or an image of our own (Alpine, both server packages, multi-arch, digest-pinned, scanned and released by us) | Only the two official images, both already pinned in the repository | Both official images |
| Maintenance | A new image and its build, scan, signing and Dependabot entry, needed again at every major | One script, reused at the next major by changing two pins | Two image lines forever, and a choice on every install. Dependabot cannot follow an image chosen by a variable. CI and tests are doubled |
| Speed | Fast (`--link`), minutes for any size | Proportional to the data. The store is small (metadata, audit, CSV datasets of at most the upload limit each) | None needed |
| Failure modes | Locale, collation and catalog checks of `pg_upgrade`. A `--link` upgrade that fails midway can leave the old cluster unusable. Ownership mismatch between images | Ordinary `pg_dump` and `pg_restore`, the same path as the tested restore (`store-backup-restore`) | 18 reaches end of life (November 2030) with the problem not solved |
| Backup | A separate step | The dump is the backup, and the 18 directory stays untouched | Not needed |
| Rollback | Old cluster untouched only without `--link` | Old cluster untouched, and the dump | Not needed |

**Choice: B.** It uses no image we do not already pin, follows the restore path the project already tests, keeps the 18 directory as it was, and fits the size of the store. A's only advantage is speed, which this store does not need, and it costs an image to own at every major. C postpones the same work and doubles the matrix.

The script pins the old image (`postgres:18-alpine@sha256:123b17998ccaf47e53b502e8c6a1e79afd8f579c6f3eec83c563da026f957395`, the 18 image that `deploy/compose.yaml` ran before this change, inspected or pulled before the stack is stopped, a constant that it alone uses) and reads the new image from `deploy/compose.yaml`, so the target can never differ from what the stack runs.

### 2. The dump

The server of the old image is started in its own container on the volume, as uid 70 (`postgres` in the Alpine image, the owner of the volume) with `--read-only`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--network none` and tmpfs at `/var/run/postgresql` and `/tmp`. The dump uses that server's own tools over the local socket, as the existing 17 to 18 instructions do:

- `pg_dumpall --globals-only` (roles and their password hashes), kept to compare and as part of the backup;
- `pg_dump --format=custom` of `paneloom` and of `paneloom_sandbox`.

A dump made by the older `pg_dump` restores into a newer server. Running the 19 `pg_dump` against the 18 server would need a network between two containers for no gain on this data.

The files go to a new host directory (default `./paneloom-store-backup-<UTC timestamp>/`, option `--out`), never into the volume. Before anything else changes the script checks that each file is non-empty, that `pg_restore --list` reads each custom dump, and records the row count of `sources`, `dashboards`, `dashboard_versions`, `audit`, `settings` and `schema_migrations`, and of every table of `paneloom_sandbox`.

**Store shape.** The script handles the quick start's store: the roles `paneloom`, `paneloom_sandbox_writer` and `paneloom_sandbox_reader` (plus the built-in `pg_*`), and the databases `paneloom`, `paneloom_sandbox` and `postgres`. Any other role or database means the volume was changed by hand. The script then stops **before** it creates anything, lists the names (no passwords) and points to the manual `pg_dumpall` path in `deploy/README.md`. This covers the store the quick start makes and does not guess about others.

### 3. The new cluster and the restore

The new image is run on the same volume as uid 70, with the same hardening, the same `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `SANDBOX_WRITER_PASSWORD` and `SANDBOX_READER_PASSWORD` that Compose would pass (read the same way: the environment, then `deploy/.env`, then the dev-only defaults of `deploy/compose.yaml`), and with `deploy/postgres-init` mounted. It runs `initdb` into `19/docker` and the init script creates the sandbox database and roles exactly as on a new install. The dumps are then restored as the bootstrap superuser with `pg_restore --exit-on-error` into `paneloom` and `paneloom_sandbox`, **keeping owners and grants** (no `--no-owner`), so that the CSV tables stay owned by the writer and readable by the reader. The roles exist already because the init script made them. Their passwords come from the same variables, which `docs/operations.md` already says must match the database. The globals dump is not replayed: replaying it would fail on roles that already exist, and the store-shape check guarantees that the roles are the three above.

The script then compares the row counts with those of step 2 and stops the container. Any difference or error is a failure.

**On failure after the 19 directory was created**, the script removes `/var/lib/postgresql/19`, only when it created that directory in this run, so a second run can start clean. It never touches `18`. Every message names the backup directory.

**The 19 container sees only `19/`.** The official 19 entrypoint (`docker_error_old_databases`) exits when it finds another major's cluster below `/var/lib/postgresql`, so the whole volume cannot be mounted for the init. The script creates `19` as uid 70 (the volume root is owned by uid 70) and starts the container with `--mount type=volume,src=<project>_pgdata,dst=/var/lib/postgresql/19,volume-subpath=19`; `initdb` then writes `19/docker`. This needs Docker Engine 26 or newer, a documented requirement (`docs/support.md`) that the script checks first and refuses clearly below it.

Preconditions, all checked before step 2: Docker Engine 26 or newer is available; the Compose project (default `paneloom`, option `-p`) has the volume `<project>_pgdata`; the volume holds `18/docker` and no `19` directory (a `19` directory means an earlier attempt or a silent empty start: the script refuses and the doc says how to look at it and move it aside); the output directory does not exist yet. The script stops the `app` and `postgres` containers of that project with `docker compose stop`, never `down`, and removes only the containers it started itself (fixed names with the project as prefix). It pulls nothing that is not pinned and prints no password.

### 4. Detection at start: a check before the server, in the `postgres` service

The `postgres` service gets `entrypoint: ["/paneloom/check-store.sh"]` and `command: ["postgres"]`, with `deploy/postgres-start/check-store.sh` mounted read-only. The script:

1. if `/var/lib/postgresql/19/docker/PG_VERSION` exists, `exec docker-entrypoint.sh "$@"` (the image's own entrypoint, unchanged);
2. otherwise, if `/var/lib/postgresql/*/docker/PG_VERSION` exists for another major, or `/var/lib/postgresql/PG_VERSION` exists (the layout before 18), prints to stderr `paneloom: the pgdata volume holds a PostgreSQL <N> store and this stack runs PostgreSQL 19. Nothing was changed. To upgrade, see deploy/README.md "Upgrading the store from PostgreSQL 18 to 19" (scripts/upgrade-store.sh).` (for N below 18 the 17 to 18 section is named) and exits `1`;
3. otherwise (an empty volume) runs the entrypoint as in 1.

The image's own entrypoint also refuses another major's data; the check runs first so that the message is Paneloom's, and it keeps its value if an image does not check.

The major it accepts is written once in the script, and a test compares it with the tag in `deploy/compose.yaml`. The check reads the volume and writes nothing. It runs before the image's entrypoint, so no `initdb` happens. Because `postgres` never becomes healthy, `app` (which depends on `service_healthy`) never starts and `up --wait` fails.

Alternative considered: a separate one-shot service (`store-check`, uid 70, read-only volume, `network_mode: none`) with `postgres` depending on `service_completed_successfully`. It keeps the check out of the server container, but it adds a service to every hardening and port test, and some Compose versions report an exited one-shot service as a failure under `up --wait`. The wrapper adds no service and no image. It depends on the image's entrypoint being named `docker-entrypoint.sh`, which has been the case in every official image, and the upgrade test fails if that ever changes.

The app itself does not try to detect this. An empty store looks the same as a new install, so the volume is the only place that can tell them apart.

### 5. Rollback and cleanup

- **Before cleanup** (the 18 directory is still in the volume): `docker compose down` (without `-v`), then `up` with the `deploy/compose.yaml` of the commit before this change. The 18 server serves its directory as it was when the upgrade dumped it, with no store-check in the way. Anything written on 19 after the upgrade is not in it. Pointing an older 18 server at a 19 dump is not offered.
- **After cleanup** or with a damaged volume: the restore of `docs/operations.md` from the dump directory into a new database.
- **Cleanup** is the operator's step, documented and never run by a script: after the 19 stack has been checked, `docker run --rm --user 0 --cap-drop ALL --cap-add DAC_OVERRIDE --security-opt no-new-privileges --network none --read-only -v <project>_pgdata:/var/lib/postgresql <the 19 image of deploy/compose.yaml> rm -rf /var/lib/postgresql/18` (the `18` directory is owned by root, made by the image's entrypoint, and the cluster below it by uid 70, so uid 70 cannot remove it). The docs say that until then the volume needs room for both clusters, and the host needs room for the dump.

### 6. Pins, Dependabot and CI

- Compose keeps one image reference: the check runs in the `postgres` service, so it adds none. CI, `smoke-image.sh`, `restore-test.sh` and `compose-init.integration.test.ts` move to `postgres:19-alpine`. Their digest can differ from Compose as it does today, because those pins are still bumped by hand. Making them one digest is left out (an open question).
- `.github/dependabot.yml`, ecosystem `docker-compose` in `/deploy`: `ignore` `postgres` `version-update:semver-major`, with a comment that a major needs an upgrade path and its own change.
- CI job `store-upgrade` runs `scripts/upgrade-store-test.sh` on `main` and on pull requests that change `deploy/`, `scripts/upgrade-store*.sh` or the job. It uses no third-party action and runs under `act` unchanged (heavy; run before a release, not per pull request locally).

## Risks / Trade-offs

- [Running the official entrypoint as uid 70 with a read-only root needs the volume root writable by uid 70 so that `19/` can be created] → the image creates `/var/lib/postgresql` owned by `postgres`, and the upgrade test shows it on a volume made by the Compose stack. If it does not hold, the script runs that one `initdb` step as root with `CHOWN, DAC_OVERRIDE, FOWNER, SETGID, SETUID` only, as the `postgres` service already does (open question 3).
- [Dump and restore takes time on a large sandbox] → the store and the CSV limits keep it small. The doc gives the size check (`du` of the volume) and says the stack is down for the length of the run.
- [Operators who changed role passwords in the database and not in the variables] → the restored cluster has the variables' passwords. The doc says to set the variables first, as `docs/operations.md` already asks, and the upgrade test checks the sandbox roles with the variables.
- [A store changed by hand] → refused before anything changes, with the manual path named.
- [The entrypoint wrapper depends on the image's entrypoint name] → the upgrade test and the Compose smoke test start the real image through it.

## Migration Plan

1. Merge the implementation pull request (it carries the Compose bump of #771, which is then closed).
2. A Compose user who pulls it and runs `up` with an 18 volume gets the refusal, then runs `scripts/upgrade-store.sh`, then `up`, then checks, then optionally runs the cleanup.
3. New installs start on 19 directly.

## Open Questions

1. Close #771 in favour of the implementation pull request, or build the implementation on its branch? (Default: close it after merge, with no comment from an agent.)
2. Should the CI and script pins share the Compose digest exactly, with a test? Then every Dependabot digest bump of `/deploy` fails until the other pins are bumped by hand. (Default: same major only, as today.)
3. If uid 70 cannot create `19/` in the volume root, is root with the five capabilities of the `postgres` service acceptable for that one step? (Default: yes, it is what the service already does at every start.)
4. Should CI keep one PostgreSQL 18 test data source after the move? The minimum for user sources does not change, but the tested version of PostgreSQL sources moves from 18 to 19 with the CI image. (Default: no, `docs/support.md` names 19.)
