## MODIFIED Requirements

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
