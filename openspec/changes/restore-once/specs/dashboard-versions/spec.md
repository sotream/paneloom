## MODIFIED Requirements

### Requirement: A dashboard keeps its newest 500 versions

When a new version is written, the oldest versions of that dashboard beyond the newest 500 rows SHALL be deleted in the same transaction, so a dashboard holds at most 500 versions. The limit counts rows, not version numbers: a restore that replaces the restore row (see "Versions and revert" in `dashboards-api`) leaves a gap in the numbers and does not use up the limit, and a chain of such restores deletes no older version. The current version is never deleted. `GET .../versions/:version` and a revert to a deleted version answer `404` `version_not_found`.

#### Scenario: The 501st version

- **GIVEN** a dashboard with versions 1 to 500
- **WHEN** a version is saved
- **THEN** it holds versions 2 to 501, and `GET .../versions/1` is `404`

#### Scenario: A chain of restores keeps the older versions

- **GIVEN** a dashboard with 500 rows, the newest a restore row of an unchanged dashboard
- **WHEN** another version is restored and replaces that row
- **THEN** it still holds 500 rows, the oldest version is not deleted, and the numbers have a gap where the replaced row was

