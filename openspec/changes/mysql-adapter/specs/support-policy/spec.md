## ADDED Requirements

### Requirement: The tested MySQL and MariaDB versions are stated

`docs/support.md` SHALL list, under "What is tested", the MySQL and MariaDB versions of the CI matrix as the versions that the tests cover (MySQL 8.4 and 8.0, MariaDB 11.8 and 10.11, as the matrix in `ci.yaml` and the test compose file say), and SHALL say that other MySQL-protocol servers (TiDB, Vitess and PlanetScale, SingleStore, Aurora, Percona) are not tested and not promised, that MySQL 8.0 is past its vendor's end of life when that is the case on the day the page is written, and that an older server than the floor is not refused and not promised. The versions in the page SHALL equal those in the CI file and in the test compose file.

#### Scenario: Statements match the repository

- **WHEN** `docs/support.md` names the MySQL and MariaDB versions
- **THEN** they equal the image tags of `packages/data/test/images/compose.yaml` and the legs of the `data` job in the CI file

#### Scenario: Not promised

- **WHEN** `docs/support.md` is read
- **THEN** it names the untested MySQL-compatible servers and says they are not promised
