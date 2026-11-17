## ADDED Requirements

### Requirement: Two more checks, for what a second dialect can get wrong silently

`runConformance` SHALL run two more checks after `execute.results`: `execute.null-order`, which requires that `NULL` sorts last in ascending and in descending order for a dimension (`events.note`, five `NULL` rows) and for a measure that can be `NULL`; and `execute.buckets`, which runs the six buckets on the fixture and requires the rows of the `query-dialects` spec (the week starts on Monday; a Sunday belongs to the week before; instants are UTC). The suite SHALL have 21 checks in the order `introspect.shape`, `introspect.samples`, `compile.shape`, `compile.rejects-unknown`, `compile.unsupported-capability`, `compile.parameters-only`, `compile.injection-corpus`, `compile.distinct`, `execute.results`, `execute.null-order`, `execute.buckets`, `execute.types`, `execute.row-cap`, `execute.timeout`, `execute.cancel`, `execute.reusable`, `readonly.forged-compiled`, `readonly.write-forms`, `readonly.attempt-write`, `connect.invalid`, `close.idempotent`. The fixture SHALL NOT change. The Postgres adapter SHALL pass both without a change of its output. `docs/data-sources.md` SHALL list the 21 ids.

#### Scenario: Postgres passes

- **WHEN** `runConformance` runs against the Postgres adapter
- **THEN** `ok` is `true`, `passed` is 21 less the number of skipped checks, and the two new checks are `passed`

#### Scenario: A dialect that sorts null first is caught

- **GIVEN** a Postgres adapter wrapped so that its `ORDER BY` omits `NULLS LAST`
- **WHEN** the suite runs
- **THEN** `execute.null-order` is `failed`

#### Scenario: A week that starts on Sunday is caught

- **GIVEN** an adapter whose `week` bucket starts on Sunday
- **WHEN** the suite runs
- **THEN** `execute.buckets` is `failed`

### Requirement: The MySQL adapter passes the whole suite on both flavors

`runConformance` SHALL be run against the MySQL adapter, in `packages/data/test`, on each server of the CI matrix (MySQL and MariaDB), with every check that exists at that time `passed` and none `skipped` (the 21 above; the estimate checks of `query-cost-guard`, if they exist, are skipped until `estimate` is implemented for MySQL, task group 5, and that is the one allowed skip): the subject SHALL give `blockQueries` (another session holds `LOCK TABLES events WRITE` and releases it), `attemptWrite` (an `INSERT` through `unsafeExecuteForTests` with the read-only layers switched off, which the server's account may do) and `badConfigs` (an unreachable URL and a wrong password, each with a secret that must not appear in the error). The fixture SHALL be created in MySQL types from `conformanceFixture` by a seeder in the test directory (rows and column types are read from the fixture; `events.happened_at` is `datetime`, `ok` is `boolean`, `amount` is `decimal(12,2)`), as the fixture owner, with a reader account that has `SELECT` only; the adapter connects as the reader. The seeder SHALL NOT take SQL from the eval seeds.

The defects of the table "The suite catches broken adapters" SHALL also be injected into the MySQL adapter (wrapped), each failing the checks the table names; and, for MySQL, a `compile` that writes `LIKE` without `LOWER` (a case-sensitive match) SHALL fail `compile.injection-corpus`, and an `execute` that returns a killed session to the pool SHALL fail the MySQL-only test of the scenario "A late kill does not hit the next query" of `mysql-adapter`.

#### Scenario: The report

- **WHEN** the suite runs against the MySQL adapter on MySQL 8.4 and on MariaDB 11.8
- **THEN** each report is `ok: true` with the 21 checks `passed` and no other check skipped

#### Scenario: Each defect is found

- **WHEN** the suite runs on each wrapped MySQL adapter
- **THEN** the report is `ok: false` and the named checks are `failed`; the same suite on the unwrapped adapter is `ok: true`

#### Scenario: The seed does not come from the evals

- **WHEN** the files read by the MySQL seeder are listed
- **THEN** they hold `packages/data/src/conformance/fixture.ts` and no file under `packages/evals/seeds`

#### Scenario: The MariaDB floor

- **WHEN** the suite runs on MariaDB 10.11 and MariaDB 11.8 (the MariaDB legs of the CI matrix)
- **THEN** both reports are `ok: true` with no skipped check
