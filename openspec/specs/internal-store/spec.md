# internal-store Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Store connection

The service and `paneloom migrate` SHALL connect to the internal PostgreSQL store with `DATABASE_URL` (PostgreSQL 16 or newer), set the session `application_name` to `paneloom`, and honour the TLS options in the URL (`sslmode`). The store is a database separate from any user data source; nothing in this group connects to a user data source. A lost connection SHALL not stop the service: the next use SHALL reconnect.

#### Scenario: Application name

- **GIVEN** the service is ready
- **WHEN** `SELECT DISTINCT application_name FROM pg_stat_activity WHERE datname = current_database()` is run by another session
- **THEN** it includes `paneloom`

#### Scenario: Database restart

- **GIVEN** the service is ready and PostgreSQL is restarted
- **WHEN** a client polls `GET /readyz` for up to 30 seconds
- **THEN** it returns `200` and the service process was not restarted

### Requirement: Migration files

SQL migrations SHALL live in `packages/backend/migrations/` (in the image: `/app/migrations/`) as files named `NNNN_<snake_case_name>.sql`, where `NNNN` is a four-digit version. Versions SHALL start at `0001` and have no gaps or duplicates. The repository SHALL ship `0001_baseline.sql`, which creates the table `store_info (key text primary key, value text not null)` and inserts the row `('schema_family', 'paneloom')`. Migrations are forward-only: there are no down migrations. A migration SHALL NOT contain statements that cannot run inside a transaction.

#### Scenario: Naming

- **WHEN** the file names in `packages/backend/migrations/` are listed
- **THEN** each matches `^[0-9]{4}_[a-z0-9_]+\.sql$`, the versions are `1..N` without gaps, and `0001_baseline.sql` exists

### Requirement: Migrate command

`paneloom migrate` SHALL connect to the store, create `schema_migrations (version integer primary key, name text not null, checksum text not null, applied_at timestamptz not null default now())` if it does not exist, and apply every shipped migration that is not recorded, in ascending version order. Each migration SHALL run in its own transaction together with the insert of its `schema_migrations` row (`version` as an integer, `name` the part of the file name between the underscore and `.sql`, `checksum` the lowercase hex SHA-256 of the file bytes). For every migration it applies it SHALL log a line with `msg` `migration applied` and fields `version` and `name`. When nothing is pending it SHALL log `no pending migrations`. It SHALL exit `0` on success.

#### Scenario: Fresh database

- **GIVEN** an empty database
- **WHEN** `paneloom migrate` is run
- **THEN** it exits `0`, `schema_migrations` has exactly one row `(1, 'baseline', <sha256 of 0001_baseline.sql>)`, table `store_info` exists with the row `('schema_family', 'paneloom')`, and stdout has a `migration applied` line with `version` `1`

#### Scenario: Idempotent

- **GIVEN** the previous scenario has run
- **WHEN** `paneloom migrate` is run again
- **THEN** it exits `0`, logs `no pending migrations`, and `applied_at` of version `1` is unchanged

#### Scenario: Only pending migrations run

- **GIVEN** a migrated database and a directory with `0001_baseline.sql` and a new valid `0002_add_demo.sql` mounted over the migrations directory
- **WHEN** `paneloom migrate` is run
- **THEN** only version `2` is applied and `schema_migrations` has two rows

#### Scenario: Order

- **GIVEN** a directory with `0001_baseline.sql`, `0002_a.sql` and `0003_b.sql` where `0003_b.sql` depends on a table created by `0002_a.sql`
- **WHEN** `paneloom migrate` is run on an empty database
- **THEN** it exits `0` and versions `1`, `2`, `3` are recorded in that `applied_at` order

#### Scenario: Failing migration is atomic

- **GIVEN** a directory with `0001_baseline.sql` and `0002_bad.sql` containing `CREATE TABLE half_done (id int); SELECT * FROM does_not_exist;`
- **WHEN** `paneloom migrate` is run on an empty database
- **THEN** it exits `1`, `schema_migrations` has a row for version `1` only, and table `half_done` does not exist

#### Scenario: Unreachable store

- **GIVEN** `DATABASE_URL` points to a host that does not answer
- **WHEN** `paneloom migrate` is run
- **THEN** it exits `1` within 15 seconds

#### Scenario: Read-only filesystem

- **GIVEN** the production image runs `migrate` with `--read-only --cap-drop=ALL --user 65532` and no writable mounts
- **WHEN** it runs against an empty database
- **THEN** it exits `0`

### Requirement: Checksum protection

If a recorded migration's `checksum` differs from the checksum of the shipped file with the same version, `paneloom migrate` SHALL exit `1` without applying anything, and write to stderr a line that names the version.

#### Scenario: Edited migration

- **GIVEN** a migrated database in which `UPDATE schema_migrations SET checksum = 'x' WHERE version = 1` was run
- **WHEN** `paneloom migrate` is run
- **THEN** it exits `1` and stderr contains `0001` or `version 1`

### Requirement: Concurrent runs

`paneloom migrate` SHALL hold the session-level advisory lock `pg_advisory_lock(hashtextextended('paneloom:migrate', 0))` for the whole run. If it cannot get the lock within 60 seconds it SHALL exit `1`. Concurrent runs SHALL result in every migration applied exactly once.

#### Scenario: Two at once

- **GIVEN** an empty database
- **WHEN** two `paneloom migrate` processes are started at the same moment
- **THEN** both exit `0` and `schema_migrations` has exactly one row per shipped version

#### Scenario: Waits for the lock

- **GIVEN** another session holds `pg_advisory_lock(hashtextextended('paneloom:migrate', 0))`
- **WHEN** `paneloom migrate` is started and the other session releases the lock 5 seconds later
- **THEN** the command did not exit before the release, then exits `0` and the migrations are applied

#### Scenario: Lock timeout

- **GIVEN** another session holds the lock and does not release it
- **WHEN** `paneloom migrate` is run
- **THEN** it exits `1` between 55 and 70 seconds after the start

### Requirement: AUTO_MIGRATE

With `AUTO_MIGRATE=true` the service SHALL run the same migration procedure as `paneloom migrate` (same lock, same rules) after the first successful store connection and before `/startupz` returns `200`. A failed automatic migration SHALL be logged at level `error` and retried at least every 5 seconds, and `/startupz` SHALL stay `503` meanwhile. With `AUTO_MIGRATE=false` or unset the service SHALL NOT change the schema.

#### Scenario: Enabled

- **GIVEN** an empty database and `AUTO_MIGRATE=true`
- **WHEN** the service is started and `GET /startupz` is polled for up to 15 seconds
- **THEN** it returns `200` and `schema_migrations` has a row for version `1`

#### Scenario: Several replicas

- **GIVEN** an empty database
- **WHEN** three service processes with `AUTO_MIGRATE=true` are started at the same moment
- **THEN** all three reach `/readyz` `200` within 30 seconds and `schema_migrations` has exactly one row per shipped version

#### Scenario: Failure is retried

- **GIVEN** `AUTO_MIGRATE=true` and a migrations directory whose `0002_bad.sql` fails
- **WHEN** the service is started
- **THEN** `/startupz` stays `503` for at least 10 seconds, `/livez` returns `200`, and stdout contains at least two log lines with level `error`

#### Scenario: Disabled

- **GIVEN** an empty database and `AUTO_MIGRATE=false`
- **WHEN** the service runs for 10 seconds
- **THEN** the database has no table in schema `public`

### Requirement: The tables of jobs

One migration (`0015_alerts_reports.sql`; the next free number when it is written, and the fixture is then the one of the number before it) SHALL create, in one transaction, `webhook_destinations` (`id`, `name` unique, `url_ciphertext`, `host`, `port`, `secret_ciphertext`, `previous_secret_ciphertext`, `previous_secret_until`, `secret_rotated_at`, `created_by_id`, `created_by_kind`, `created_by_label`, `created_at`, `updated_at`), `jobs` (`id`, `kind` `alert` or `report`, `name`, `dashboard_id` referencing `dashboards` `ON DELETE CASCADE`, `widget_id`, `config` jsonb, `schedule` jsonb, `timezone`, `enabled`, `disabled_reason`, `state`, `state_since`, `streak`, `failures`, `notified_trigger`, `last_notified_at`, `last_value`, `last_checked_at`, `last_error_class`, `anchor_at`, `next_run_at`, `lease_owner`, `lease_until`, `recipients` text array, the `created_by_*` columns and timestamps, with checks on `kind`, `state` and `disabled_reason`), `job_webhooks` (`job_id` cascade, `destination_id` `ON DELETE RESTRICT`, primary key of both), `job_runs` (`id`, `job_id` cascade, `scheduled_for`, `trigger`, `status`, `attempts`, `error_class`, `dashboard_version`, `outcome` jsonb, `trace_id`, `started_at`, `finished_at`, unique `(job_id, scheduled_for, trigger)` with manual runs keyed by their start time) and `deliveries` (`id` uuid, `run_id` cascade, `job_id`, `channel`, `target`, `event`, `status`, `attempts`, `next_attempt_at`, `lease_owner`, `lease_until`, `error_class`, `created_at`, `sent_at`, unique `(run_id, target)`), the indexes the claims need (a partial index on `jobs (next_run_at) WHERE enabled`, one on `deliveries (next_attempt_at) WHERE status = 'pending'`), and the rebuilt `audit_kind_check`. The migration SHALL be additive (no existing table changes except that check), so a replica of the previous version keeps running during a rolling update. The columns `url_ciphertext` and `secret_ciphertext` SHALL hold only sealed values; no table SHALL hold a plaintext address of a webhook or a webhook secret. `job_runs.outcome` and `deliveries` SHALL hold numbers, states and classes only (see `notification-delivery`). A fixture of the store before the migration SHALL exist, by the newest-1 rule of `upgrade-fixture.test.ts`: for the newest migration N, a fixture `store-<N-1>-v<V>.sql` (or a later one) made by the code before the migration, with its paragraph in `fixtures/upgrade/README.md` and an `upgrade-<N-1>.integration.test.ts` that restores it; no file name of a fixture is written in this requirement, because the number moves with each migration. The lists of applied versions in tests SHALL come from `migrationVersions()` so no test needs an edit for the new number.

#### Scenario: Apply on the old store

- **WHEN** `paneloom migrate` runs on the fixture of the store before this migration
- **THEN** the old migrations keep their checksums, the new one is applied, the tables exist and are empty, and `/readyz` reports ready

#### Scenario: Cascades

- **GIVEN** a source with a dashboard that has an alert with runs and deliveries
- **WHEN** the source is deleted with its dashboard
- **THEN** the jobs, runs and deliveries are gone, a destination used by a job cannot be deleted (`RESTRICT`), and an unused one is deleted

#### Scenario: The fixture rule

- **WHEN** `upgrade-fixture.test.ts` runs
- **THEN** it passes only because a fixture ending at the migration before the newest one (or later) exists

### Requirement: The timestamps of an alert's notices

The table `jobs` SHALL hold `last_trigger_at` (when the last `alert.triggered` notice was queued; the cooldown counts from it) and `last_notice_at` (when the last notice of any kind was queued; the reminder counts from it), both nullable `timestamptz`, in place of the single `last_notified_at` that the requirement "The tables of jobs" lists. No column named `last_notified_at` SHALL exist.

#### Scenario: The columns

- **WHEN** `paneloom migrate` has run
- **THEN** `jobs` has `last_trigger_at` and `last_notice_at`, both null for a new row, and no `last_notified_at`
