## ADDED Requirements

### Requirement: A dashboard keeps its newest 500 versions

When a new version is written, the versions of that dashboard numbered 500 or more below it SHALL be deleted in the same transaction, so a dashboard holds at most 500 versions. The current version is never deleted. `GET .../versions/:version` and a revert to a deleted version answer `404` `version_not_found`.

#### Scenario: The 501st version

- **GIVEN** a dashboard with versions 1 to 500
- **WHEN** a version is saved
- **THEN** it holds versions 2 to 501, and `GET .../versions/1` is `404`
