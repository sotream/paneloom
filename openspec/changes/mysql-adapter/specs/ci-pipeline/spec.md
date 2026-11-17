## ADDED Requirements

### Requirement: MySQL and MariaDB servers in the integration jobs

The `data` job SHALL run the MySQL adapter's integration tests, the conformance suite included, against three servers started by the tests on the runner's Docker, as it does for PostgreSQL: MySQL 8.4 LTS (the floor and the only MySQL leg), MariaDB 11.8 LTS and MariaDB 10.11 LTS (the MariaDB floor). MySQL 8.0 is not a leg: it reached end of life and is not supported. The `integration` job SHALL have a MySQL 8.4 and a MariaDB 11.8 service container with health checks for the backend's API tests, with `TEST_MYSQL_URL` and `TEST_MARIADB_URL` set to them. Every image SHALL be pinned by digest (`name:tag@sha256:...`) in one test-only compose file, `packages/data/test/images/compose.yaml`, that the tests and the workflow read, and the Dependabot configuration SHALL watch that directory (`package-ecosystem: docker-compose`) with the same cooldown as the other entries. In CI (`CI=true`) a missing server or a missing variable SHALL fail the job and SHALL NOT skip the tests; outside CI the tests that need a MySQL server SHALL be skipped with a message that names the variable. While the workflow runs only when started by hand (it does since #252), the legs run when it is started; when its triggers are restored they run as the `scope` job decides. The jobs SHALL keep their names, so the required checks of `docs/ci-gates.md` do not change. The images SHALL be started on `127.0.0.1` with test-only passwords, with no volume and removed after the run (the watchdog that removes the PostgreSQL container removes them too), and no job SHALL use `docker volume prune`.

#### Scenario: Pinned

- **WHEN** `packages/data/test/images/compose.yaml` and the `services` of the `integration` job are read
- **THEN** every image reference has a digest, and a test fails for one that has none

#### Scenario: Watched

- **WHEN** `.github/dependabot.yml` is read
- **THEN** an entry `docker-compose` covers `/packages/data/test/images` with a cooldown of seven days

#### Scenario: A missing server fails in CI

- **WHEN** the MySQL tests run with `CI=true` and no server
- **THEN** they fail, and with `CI` unset they are skipped with the name of the variable

#### Scenario: The job names are unchanged

- **WHEN** the job names of `ci.yaml` and the list in `docs/ci-gates.md` are compared
- **THEN** they are equal

#### Scenario: Cleanup

- **WHEN** the data tests end, normally or by a signal
- **THEN** no container started by them is left (`docker ps -a` shows none with their label)
