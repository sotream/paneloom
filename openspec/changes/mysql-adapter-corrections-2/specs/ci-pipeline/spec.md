## MODIFIED Requirements

### Requirement: MySQL and MariaDB servers in the integration jobs

The `data` job SHALL run the MySQL adapter's integration tests, the conformance suite included, against three servers: MySQL 8.4 LTS (the floor and the only MySQL leg), MariaDB 11.8 LTS and MariaDB 10.11 LTS (the MariaDB floor). MySQL 8.0 is not a leg: it reached end of life and is not supported. The servers are read by the tests from `MYSQL_TEST_URL` and `MARIADB_TEST_URL` (a `mysql://` URL of the root account of one server each, database `mysql`); when `CI` is set and neither variable is given, `pnpm --filter @paneloom/data test:integration` starts the servers of `packages/data/test/images/compose.yaml` on the runner's Docker (MySQL 8.4 and MariaDB 11.8 for the whole run, then MariaDB 10.11 for the MySQL suites alone), with random test-only passwords, bound to `127.0.0.1`, and removes them as it removes PostgreSQL. The `integration` job SHALL have a MySQL 8.4 and a MariaDB 11.8 service container with health checks for the backend's API tests, with `MYSQL_TEST_URL` and `MARIADB_TEST_URL` set to them. Every image SHALL be pinned by digest (`name:tag@sha256:...`) in one test-only compose file, `packages/data/test/images/compose.yaml`, and the services of the `integration` job SHALL use the same references; the Dependabot configuration SHALL watch that directory (`package-ecosystem: docker-compose`) with the same cooldown as the other entries. In CI (`CI` set) a MySQL suite with no server SHALL fail and SHALL NOT be skipped; outside CI it SHALL be skipped with a message that names the variable. While the workflow runs only when started by hand (it does since #252), the legs run when it is started; when its triggers are restored they run as the `scope` job decides. The jobs SHALL keep their names, so the required checks of `docs/ci-gates.md` do not change. No job SHALL use `docker volume prune`.

#### Scenario: Pinned

- **WHEN** `packages/data/test/images/compose.yaml` and the `services` of the `integration` job are read
- **THEN** every image reference has a digest, the MySQL 8.4 and MariaDB 11.8 references of the job equal those of the file, and a test fails for one that differs or has no digest

#### Scenario: Watched

- **WHEN** `.github/dependabot.yml` is read
- **THEN** an entry `docker-compose` covers `/packages/data/test/images` with a cooldown of seven days

#### Scenario: A missing server fails in CI

- **WHEN** a MySQL suite runs with `CI` set and no server
- **THEN** it fails, and with `CI` unset it is skipped with the name of the variable

#### Scenario: The servers of the data job

- **WHEN** the `data` job runs with `CI` set
- **THEN** the script starts MySQL 8.4 and MariaDB 11.8 for the whole run, then MariaDB 10.11 for the MySQL suites, and removes every container it started, normally or by a signal
