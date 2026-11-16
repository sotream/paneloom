# store-backup-restore Specification

## Purpose
TBD - created by archiving change production-readiness-ops. Update Purpose after archive.

## Requirements

### Requirement: What a backup contains

`docs/operations.md` SHALL list what a backup of the internal store needs: a custom-format `pg_dump` of the application database (tables `sources`, `dashboards`, `dashboard_versions`, `settings`, `audit`, `schema_migrations` and the others in `packages/backend/migrations`), the `SECRET_KEY` kept in a secret store apart from the dump, the roles of the CSV sandbox, and, when CSV datasets matter, the sandbox database `paneloom_sandbox`. It SHALL say that a dump of one database holds no roles.

#### Scenario: Key and dump

- **WHEN** an operator reads the backup section
- **THEN** it says the dump is useless for sources without the `SECRET_KEY` it was written under, and that the key is not stored next to the dump

### Requirement: Restore into a new database

The documented restore SHALL load the dump into an empty database with `pg_restore --exit-on-error`, run `paneloom migrate`, check `paneloom healthcheck readyz`, and only then point `DATABASE_URL` at it. `--clean` SHALL NOT be shown against a database that serves traffic.

#### Scenario: Restore from a dump of an older version

- **WHEN** the dump was written by a version with fewer migrations
- **THEN** `paneloom migrate` applies the missing ones after the restore and the service becomes ready

### Requirement: A tested restore

`scripts/restore-test.sh` SHALL start a throwaway PostgreSQL (digest-pinned, its own Compose project or container names, removing only what it created), run `paneloom migrate`, write fixture rows through the service (a source with credentials, a dashboard with two versions, an audit entry), dump the database, restore the dump into a new empty database, start the service on it with the same `SECRET_KEY` and check: `/readyz` answers 200; the dashboard and its versions read back equal; the source lists and its stored credential decrypts (a connection test against the fixture source succeeds); the audit entry is listed. It SHALL then start the service with a different `SECRET_KEY` and check that the source credential is refused with an error and no value in the log. It SHALL exit non-zero on any failed check and remove its containers and volumes in every case. The CI job `restore` SHALL run it. A test SHALL show that the script fails on a corrupted dump and on a missing dump.

#### Scenario: Good restore

- **WHEN** the script runs against a good dump
- **THEN** every check passes and the exit code is 0

#### Scenario: Wrong key

- **WHEN** the restored store is served with another `SECRET_KEY`
- **THEN** the source credential cannot be read, the error names no key or credential, and the script counts this as the expected result

#### Scenario: Corrupt dump

- **WHEN** the dump is truncated
- **THEN** the script exits non-zero and removes its containers

#### Scenario: Cleanup

- **WHEN** the script ends, with or without failure
- **THEN** none of its containers or volumes remain, and no container or volume it did not create is touched

### Requirement: Restore is exercised before go-live

The go-live checklist SHALL require one run of the documented restore, by hand, on the operator's real backup tooling and platform, with the time it took written down.

#### Scenario: Drill recorded

- **WHEN** the gate "restore tested" is ticked
- **THEN** it names the backup used, the date and how long the restore took
