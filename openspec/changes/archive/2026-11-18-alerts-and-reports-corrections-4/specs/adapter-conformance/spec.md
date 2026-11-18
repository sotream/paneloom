## MODIFIED Requirements

### Requirement: The MySQL adapter passes the whole suite on both flavors

`runConformance` SHALL be run against the MySQL adapter, in `packages/data/test`, on each server of the CI matrix (MySQL and MariaDB), with every check that exists at that time `passed` except `compile.unsupported-capability`, which is `skipped` with a reason because the MySQL adapter supports the whole vocabulary of `querySpecSchema` (as `adapter-conformance` says: skipped if the adapter lacks none), and that is the one allowed skip: the subject SHALL give `blockQueries` (another session holds `LOCK TABLES events WRITE` and releases it), `attemptWrite` (an `INSERT` through `unsafeExecuteForTests` with the read-only layers switched off, which the server's account may do) and `badConfigs` (an unreachable URL and a wrong password, each with a secret that must not appear in the error). The fixture SHALL be created in MySQL types from `conformanceFixture` by a seeder in the test directory (rows and column types are read from the fixture; `events.happened_at` is `datetime`, `ok` is `boolean`, `amount` is `decimal(12,2)`), as the fixture owner, with a reader account that has `SELECT` only; the adapter connects as the reader. The seeder SHALL NOT take SQL from the eval seeds.

The defects of the table "The suite catches broken adapters" SHALL also be injected into the MySQL adapter (wrapped), each failing the checks the table names; and, for MySQL, a `compile` that writes `LIKE` without `LOWER` (a case-sensitive match) SHALL fail `compile.injection-corpus`, and an `execute` that returns a killed session to the pool SHALL fail the MySQL-only test of the scenario "A late kill does not hit the next query" of `mysql-adapter`.

#### Scenario: The report

- **WHEN** the suite runs against the MySQL adapter on MySQL 8.4 and on MariaDB 11.8
- **THEN** each report is `ok: true` with every check `passed` but `compile.unsupported-capability`, the one skipped check

#### Scenario: Each defect is found

- **WHEN** the suite runs on each wrapped MySQL adapter
- **THEN** the report is `ok: false` and the named checks are `failed`; the same suite on the unwrapped adapter is `ok: true`

#### Scenario: The seed does not come from the evals

- **WHEN** the files read by the MySQL seeder are listed
- **THEN** they hold `packages/data/src/conformance/fixture.ts` and no file under `packages/evals/seeds`

#### Scenario: The MariaDB floor

- **WHEN** the suite runs on MariaDB 10.11 and MariaDB 11.8 (the MariaDB legs of the CI matrix)
- **THEN** both reports are `ok: true` and the only skipped check is `compile.unsupported-capability`
