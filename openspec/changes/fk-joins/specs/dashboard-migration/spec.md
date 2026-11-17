## ADDED Requirements

### Requirement: Joins need no version and no migration

The dashboard version SHALL stay 2 and `dashboardMigrations` SHALL gain no entry for `joins` or for the `table` of a field. A stored dashboard without them SHALL read, migrate, validate and run exactly as before; a save SHALL write version 2; a dashboard that has them SHALL be version 2 too. `docs/upgrade.md` SHALL say that a release before this one cannot read a dashboard that uses joins (its strict schema refuses the new keys; the read fails as `migration_failed`), so that after saving one the image is not rolled back without restoring the backup. No internal-store migration and no upgrade fixture generation are part of the change.

#### Scenario: A version 1 document

- **WHEN** a stored version 1 dashboard is read
- **THEN** it migrates to version 2 as before and its widgets have no `joins`

#### Scenario: A document with joins

- **WHEN** a dashboard with a joined widget is saved and read back
- **THEN** it is version 2, the stored document equals what was saved, and `migrateDashboard` reports `steps: 0`

#### Scenario: The upgrade test

- **WHEN** the upgrade integration test restores the store of the previous release
- **THEN** it passes unchanged and a fixture generation is not required
