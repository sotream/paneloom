# upgrade-test Specification

## Purpose
TBD - created by archiving change production-readiness-ops. Update Purpose after archive.

## Requirements

### Requirement: A store written by the previous version

The repository SHALL keep a fixture generation: a dump of an internal store written by the previous version of the code, with its migrations applied up to the last one of that version and with dashboards at the previous dashboard version (today `1`), including a dashboard with several saved versions, a pinned field and a BarChart and a DataTable in the version 1 shape. A README next to the fixture SHALL name the commit and the commands that made it. It SHALL hold test values only.

#### Scenario: Provenance

- **WHEN** a fixture is reviewed
- **THEN** its README gives the commit it was made from and the commands to make it again

### Requirement: Upgrading that store

An integration test (run by the CI job `integration`) SHALL restore the fixture into an empty database, run `paneloom migrate` with the current build and check: every migration of the fixture keeps its stored checksum; every newer migration is applied; `/readyz` answers 200; a version 1 dashboard is returned at version 2 (`migrateDashboard` 1 to 2: a bar chart over time reads as a line chart, a table's alias list reads as column objects) and every widget still runs; each stored version row is byte for byte as before; a save writes a version 2 row and leaves the version 1 rows; a revert to a version 1 row writes a new version 2 row. The history (versions and undo) SHALL be intact.

#### Scenario: Read after upgrade

- **WHEN** the current build reads a dashboard that the previous version wrote at version 1
- **THEN** the response carries a version 2 description that the validator accepts, and the stored row still holds the version 1 document

#### Scenario: Migration fails

- **WHEN** a stored document does not migrate to a valid dashboard
- **THEN** the read answers `500` with `migration_failed` and the other dashboards are not affected

#### Scenario: Edited migration

- **WHEN** a released migration file is changed
- **THEN** `paneloom migrate` on the fixture refuses it because the checksum differs

### Requirement: Every change of shape adds a generation

A new file in `packages/backend/migrations`, or a new `DASHBOARD_VERSION`, SHALL come with a new fixture generation made by the code before the change. A test SHALL fail when the newest fixture is older than the newest migration file or the dashboard version, so the upgrade test cannot be left behind. `docs/upgrade.md` SHALL say that this test is what backs the statement that migrations only go forward.

#### Scenario: New migration without a fixture

- **WHEN** `0005_x.sql` is added and the fixture generation still ends at `0004`
- **THEN** the test fails and says a fixture of the store before `0005` is needed

### Requirement: Rolling back is described by what is tested

`docs/upgrade.md` SHALL state that the restore of the backup taken before the upgrade, as proved by the restore test, is the supported way back when a migration was not additive, and that the test does not run an older image against a newer schema.

#### Scenario: Reader checks the claim

- **WHEN** an operator reads the rollback section
- **THEN** it names the restore test and does not promise that an older image runs on a newer schema
