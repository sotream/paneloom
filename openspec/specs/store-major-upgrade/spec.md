# store-major-upgrade Specification

## Purpose
TBD - created by archiving change postgres-19. Update Purpose after archive.

## Requirements

### Requirement: The Compose store runs PostgreSQL 19

`deploy/compose.yaml` SHALL run the `postgres` service on `postgres:19-alpine` pinned by digest, with the volume `pgdata` at `/var/lib/postgresql` as today. `.github/workflows/ci.yaml` (`POSTGRES_IMAGE` and the `integration` service), `scripts/smoke-image.sh`, `scripts/restore-test.sh` and `packages/backend/test/compose-init.integration.test.ts` SHALL pin `postgres:19-alpine` by digest. `docs/support.md` SHALL name PostgreSQL 19 for the internal store, the CSV sandbox and the test data sources, and the `README.md` badge SHALL show 19. The minimum for an external store SHALL stay PostgreSQL 16 (`internal-store`, `docs/install.md`, `docs/deploy-guide.md`), and no application SQL or migration SHALL use a feature that PostgreSQL 16 lacks. The supported and minimum versions of user data sources SHALL NOT change. The full `integration` and `data` jobs SHALL pass on 19, and the upgrade fixtures SHALL load and migrate on 19 unchanged.

#### Scenario: Versions agree

- **WHEN** the docs test reads `deploy/compose.yaml`, the CI file and `docs/support.md`
- **THEN** all name PostgreSQL 19 and each image reference is pinned by `@sha256:`

#### Scenario: The fixtures still upgrade

- **WHEN** the `integration` job runs the upgrade tests against PostgreSQL 19
- **THEN** every fixture generation loads, `paneloom migrate` applies the newer migrations with the stored checksums kept, and the tests pass unchanged

### Requirement: The store is checked before the server starts

The `postgres` service SHALL run `deploy/postgres-start/check-store.sh` (mounted read-only) as its entrypoint, with `command: ["postgres"]`, before the image's own `docker-entrypoint.sh`. When the volume holds a 19 cluster (`19/docker/PG_VERSION`) or nothing, the script SHALL hand over to `docker-entrypoint.sh` with the same arguments. When it holds a cluster of another major (`<N>/docker/PG_VERSION`, or `PG_VERSION` at the volume root for the layout before 18) and no 19 cluster, it SHALL print to stderr one message that names the major it found, says that nothing was changed, and names `deploy/README.md` "Upgrading the store from PostgreSQL 18 to 19" and `scripts/upgrade-store.sh` (for a major below 18, the section "Upgrading from PostgreSQL 17 to 18"), and SHALL exit `1`. It SHALL write nothing to the volume and SHALL never delete, move or initialise anything. The major it accepts SHALL equal the tag in `deploy/compose.yaml`, which a test checks. The service keeps its hardening (`no-new-privileges`, `cap_drop: [ALL]` and the same `cap_add`).

#### Scenario: An 18 volume

- **GIVEN** a `pgdata` volume written by the 18 stack
- **WHEN** `docker compose -f deploy/compose.yaml up -d --wait` is run with the 19 stack
- **THEN** the command fails, the `postgres` log holds the message naming PostgreSQL 18 and the README section, `app` never started, no `19` directory exists in the volume, and the names, sizes and modification times of the files below `18/` are unchanged (the server never ran on it)

#### Scenario: A fresh volume

- **WHEN** `scripts/smoke-compose.sh` runs on a new project
- **THEN** every check passes as before, the sandbox roles exist, and the server reports `server_version_num` of at least `190000`

#### Scenario: Restart of a 19 store

- **GIVEN** a running 19 stack with data
- **WHEN** it is stopped and started again
- **THEN** it becomes healthy with the same data, and the check prints nothing

### Requirement: One upgrade script for Compose installs

`scripts/upgrade-store.sh` SHALL upgrade the store of a Compose project (default `paneloom`, option `-p`) from PostgreSQL 18 to the major of `deploy/compose.yaml`, by dump and restore with the two official images only: the 18 image pinned by digest in the script (`postgres:18-alpine@sha256:123b1799…`, the one Compose ran before), the 19 image read from `deploy/compose.yaml`. It SHALL build no image and pull nothing unpinned. Every container it starts SHALL run as uid 70 (the image's `postgres` user, owner of the volume), with `--read-only`, tmpfs at `/var/run/postgresql` and `/tmp`, `--cap-drop ALL`, `--security-opt no-new-privileges` and `--network none`, under names prefixed with the project, and SHALL be removed by the script on every exit. Only these containers are removed. The script SHALL print no password and no key.

Before it changes anything it SHALL check, and stop with a message naming `deploy/README.md` if any check fails: Docker Engine is 26 or newer (the 19 container mounts a volume subpath) and available; the volume `<project>_pgdata` exists and holds `18/docker` and no `19` directory; the output directory does not exist. It SHALL then stop the `app` and `postgres` containers of the project with `docker compose stop` (never `down`, never `-v`).

The steps SHALL be, in order:

1. **Backup.** Start the 18 server on the volume and write, with its own tools over the local socket, `pg_dumpall --globals-only` and a custom-format `pg_dump` of `paneloom` and of `paneloom_sandbox` into a new host directory (default `./paneloom-store-backup-<UTC timestamp>/`, option `--out`), never into the volume. Check that each file is non-empty and that `pg_restore --list` reads each dump. Record the row counts of `sources`, `dashboards`, `dashboard_versions`, `audit`, `settings`, `schema_migrations` and of every table of `paneloom_sandbox`.
2. **Shape.** When a role other than `paneloom`, `paneloom_sandbox_writer`, `paneloom_sandbox_reader` and the built-in `pg_*` roles exists, or a database other than `paneloom`, `paneloom_sandbox` and `postgres`, stop the 18 server, list the names (no passwords) and stop before creating anything, pointing to the manual path in `deploy/README.md`.
3. **New cluster.** Stop the 18 server. Start the 19 image on the same volume with the same `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `SANDBOX_WRITER_PASSWORD` and `SANDBOX_READER_PASSWORD` that Compose passes (the environment, then `deploy/.env`, then the dev-only defaults of `deploy/compose.yaml`) and with `deploy/postgres-init` mounted, so that `19/docker` is created as on a new install. The official entrypoint refuses to initialise when it sees another major's data, so the script creates `19` in the volume as uid 70 and mounts only that subdirectory (`--mount type=volume,...,dst=/var/lib/postgresql/19,volume-subpath=19`) into the 19 container.
4. **Restore.** Restore both dumps as the bootstrap superuser with `pg_restore --exit-on-error`, keeping owners and grants, and compare the row counts with step 1.
5. **Finish.** Stop the 19 server and print the backup directory, the next command (`docker compose -f deploy/compose.yaml up -d --wait`), the rollback and the cleanup.

The script SHALL never change or remove the `18` directory. When a step after 3 fails, it SHALL remove `/var/lib/postgresql/19` only when it created that directory in this run, keep the backup directory, name it, and exit non-zero.

#### Scenario: Upgrade keeps everything

- **GIVEN** an 18 store written through the service: a PostgreSQL source with a stored credential, a dashboard with two versions, an audit entry and a CSV dataset
- **WHEN** `scripts/upgrade-store.sh` runs and the 19 stack is started with the same `SECRET_KEY`
- **THEN** `/readyz` answers `200`, the dashboard and its versions read back equal, the source's credential decrypts and its connection test passes, the audit entry is listed, the CSV dataset's table is listed and a widget on it returns the same rows, a new CSV upload succeeds, and the `18` directory is still there with the same file names below `18/docker/base` (starting the 18 server for the dump rewrites runtime files such as `pg_internal.init`, WAL and `postmaster.pid`)

#### Scenario: Refused before any change

- **WHEN** the script runs on a volume with a `19` directory, on an empty volume, with an existing output directory, or on a store with an extra role or database
- **THEN** it exits non-zero with a message naming the reason and `deploy/README.md`, no `19` directory was created by it, and the files below `18/` are unchanged for the refusals before a server starts (an extra role is found after the 18 server ran for the backup; only the absence of a `19` directory is checked)

#### Scenario: Secrets stay out of the output

- **WHEN** the script runs with non-default passwords
- **THEN** none of the passwords appears in its output or in the backup directory's file names

### Requirement: Rollback and cleanup are documented

`deploy/README.md` SHALL have a section "Upgrading the store from PostgreSQL 18 to 19" that says: why the 19 stack refuses an 18 volume (the data of another major is never read, and a start without the check would be an empty store); that the stack is down while the script runs; how much space is needed (the volume keeps both clusters until cleanup, and the host keeps the dump; with the `du` command to check); to set the password variables before the run; the command; how to check the result; the rollback before cleanup (`docker compose down` without `-v`, then `up` with the `deploy/compose.yaml` of the previous commit, which serves the 18 cluster as it was at the upgrade, without the writes made on 19 since); the rollback after cleanup (the restore of `docs/operations.md` from the backup directory); and the cleanup command, which removes only `/var/lib/postgresql/18` in a container of the 19 image as root with only `DAC_OVERRIDE` (the directory is owned by root), to run only after the check; and that Docker Engine 26 or newer is needed. It SHALL say that no script removes the old directory. It SHALL give the manual path for a store the script refuses (`pg_dumpall` on the old stack, restore on the new one), and keep the section for volumes of PostgreSQL 17 or older. `docs/upgrade.md` SHALL have a section on the major version of the Compose store that links to it and says that Kubernetes, ECS and any external store are not affected (any PostgreSQL from 16 up), and that user data sources are not affected.

#### Scenario: Reader follows the doc

- **WHEN** an operator reads the section
- **THEN** it gives, in order, the backup location, the run, the check, both rollbacks and the cleanup, and does not ask for `down -v` or `docker volume prune` anywhere

### Requirement: Release notes say it is breaking for Compose

`CHANGELOG.md` under "Unreleased" SHALL have an entry for this change that starts with **Breaking (Compose quick start only)**, says that the internal PostgreSQL moves from 18 to 19, that an existing Compose volume is refused until `scripts/upgrade-store.sh` has run, and that Kubernetes, ECS, external stores and user data sources are not affected. The release notes of the first release that contains it SHALL repeat that entry first.

#### Scenario: Entry present

- **WHEN** `CHANGELOG.md` is read
- **THEN** the entry names the script, the README section and the unaffected deployments

### Requirement: Majors of the store come through a change

`.github/dependabot.yml` SHALL ignore `version-update:semver-major` of `postgres` for the `docker-compose` ecosystem in `/deploy`, with a comment that a new major needs an upgrade path and its own change. Digest, patch and minor updates SHALL still be proposed.

#### Scenario: Rule present

- **WHEN** `.github/dependabot.yml` is read
- **THEN** the `/deploy` entry ignores major updates of `postgres` only

### Requirement: The upgrade is tested on a real volume

`scripts/upgrade-store-test.sh` SHALL use its own Compose project (`paneloom-upgrade-test`) and remove on every exit only that project's containers, networks and volume (`docker compose -p paneloom-upgrade-test down -v`) and the containers and backup directory it made; it SHALL never run `docker volume prune`. It SHALL create an 18 store the way an existing install has one (the 18 image with `deploy/postgres-init`, the service from the current build with `AUTO_MIGRATE`), write the fixture rows of "Upgrade keeps everything" through the service, and then check in order: the refusal of "An 18 volume"; the refusals of "Refused before any change" on prepared volumes; the upgrade and every check of "Upgrade keeps everything"; the rollback (the 18 image on the same volume serves the pre-upgrade rows with `/readyz` `200`); and that the cleanup command leaves a 19 stack that still serves the same rows. Tokens, keys and passwords SHALL be generated for the run and never printed. It SHALL exit non-zero on the first failed check. The CI SHALL have a job `store-upgrade` that runs it on `main` and on pull requests that change `deploy/`, `scripts/upgrade-store*.sh` or the job, uses no third-party action, and runs under `act` without change.

#### Scenario: CI job

- **WHEN** `.github/workflows/ci.yaml` is read
- **THEN** the job `store-upgrade` exists, runs `scripts/upgrade-store-test.sh`, and uses no third-party action

#### Scenario: Cleans up only its own

- **GIVEN** another Compose project with a volume exists
- **WHEN** the test finishes, passed or failed
- **THEN** the project `paneloom-upgrade-test` has no container, network or volume left, and the other project is untouched
