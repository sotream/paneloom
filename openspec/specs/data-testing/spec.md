# data-testing Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

### Requirement: Tests own their PostgreSQL

Integration tests of `@paneloom/data` (`pnpm --filter @paneloom/data test:integration`) SHALL start the PostgreSQL server they need themselves with `docker run`, in a container named `pa-data-` followed by 8 random lowercase hexadecimal characters, from the PostgreSQL image reference (with its digest) that `deploy/compose.yaml` uses, with a random superuser password that is never printed, the port published only on `127.0.0.1` at a random free host port, and no named volume. They SHALL wait until the server accepts connections (at most 60 seconds, else fail with a message that contains `PostgreSQL did not become ready`), and SHALL remove exactly that container (`docker rm -f -v`) when the run ends, also when tests fail, time out or are interrupted by `SIGINT` or `SIGTERM`. They SHALL NOT remove, stop, inspect or reuse any container, volume or network they did not create, and SHALL NOT use `docker volume prune` or any `prune` command. If Docker is not available they SHALL fail with a message that contains the word `docker`, before running any test.

#### Scenario: A container exists during the run and not after

- **WHEN** the integration tests run and `docker ps --filter name=pa-data- --format '{{.Names}}'` is read during the run and after it
- **THEN** during the run exactly one name matching `^pa-data-[0-9a-f]{8}$` is listed (from this run), and after the run, also after a failing run, none from this run is listed

#### Scenario: Other containers are untouched

- **GIVEN** a container `pa-data-keepme` that was started by hand before the run
- **WHEN** the integration tests run to completion
- **THEN** `pa-data-keepme` is still running afterwards

#### Scenario: Interrupt

- **WHEN** the integration run receives `SIGTERM` while a test is running
- **THEN** its container is removed before the process exits

#### Scenario: No Docker

- **WHEN** the integration tests run with `docker` missing from `PATH`
- **THEN** they fail before any test with a message that contains `docker`

#### Scenario: Pinned image

- **WHEN** the image reference the tests start is compared with the PostgreSQL image of `deploy/compose.yaml`
- **THEN** they are equal, and contain `@sha256:`

### Requirement: The reference environment

On that server the tests SHALL create, per run: the database `paneloom_data_test` with the schema `fx` owned by the role `fx_owner` and holding the fixture of `adapter-conformance`, the view `recent_events`, the materialized view `kind_counts` and the table `kitchen_sink` of `schema-introspection`; the login role `fx_owner` (can write), the login role `fx_reader` (`USAGE` on `fx`, `SELECT` on its tables, nothing else, no read-only setting at role level); the database `paneloom_sandbox_test` with the login role `sb_writer` (may create schemas in it) and the login role `sb_reader` (`CONNECT` only). Passwords are fixed test-only values written in the test code (`test-only-fx-owner`, `test-only-fx-reader`, `test-only-sb-writer`, `test-only-sb-reader`); the server is reachable only from `127.0.0.1`. Integration test files SHALL run one after another (never in parallel against the same server), and each file SHALL leave the server as it found it (drop what it created).

#### Scenario: Environment is ready

- **WHEN** the setup of the integration tests has run
- **THEN** connecting as `fx_reader` to `paneloom_data_test` lets `SELECT count(*) FROM fx.events` return `12`, and the same role cannot `INSERT` into `fx.events`

#### Scenario: Files do not leak

- **WHEN** the integration tests have run to completion and the container is still up (a debug run)
- **THEN** `fx.events` still has 12 rows, `fx.accounts` 2 rows, and no `csv_*` schema exists in `paneloom_sandbox_test`

### Requirement: Unit tests need no services

Tests that need no database SHALL run in `pnpm check` and in `pnpm --filter @paneloom/data test`: the compiler, `assertSingleSelect`, `analyzeCsv`, `sanitizeIdentifier`, `DataError`, the registry, the exports and documentation checks, the corpus run through `compile` alone, `runConformance` with in-memory fake adapters (including the broken-adapter wrappers that need no database), and the argument validation of every function. Tests that need PostgreSQL SHALL be in files whose names end in `.integration.test.ts` and SHALL NOT run in `pnpm check`.

#### Scenario: Check without Docker

- **WHEN** `pnpm check` is run with `docker` missing from `PATH`
- **THEN** it exits `0` and the unit tests of `@paneloom/data` ran

#### Scenario: Split by name

- **WHEN** the test files of `packages/data` are listed
- **THEN** every file that imports `pg`, starts a container or opens a connection to PostgreSQL ends in `.integration.test.ts`, and `pnpm --filter @paneloom/data test` does not run those files

#### Scenario: Root integration script unchanged

- **WHEN** the root `pnpm test:integration` is run without `TEST_DATABASE_URL`
- **THEN** it behaves as before (exit non-zero, message naming `TEST_DATABASE_URL`) and does not start a container

### Requirement: Conformance of the Postgres adapter

The integration tests SHALL run `runConformance` against the Postgres adapter on the reference environment with the subject described in `adapter-conformance` and require the report of that scenario.

#### Scenario: Report

- **WHEN** the integration tests run
- **THEN** a test asserts `report.ok === true`, `failed === 0`, `skipped === 1`, and prints no passwords

### Requirement: CI job

`.github/workflows/ci.yaml` SHALL gain a job named `data` that checks out the repository, installs with `pnpm install --frozen-lockfile`, and runs `pnpm --filter @paneloom/data test:integration` on the runner's Docker. The rules of the `ci-pipeline` capability of group 1 apply to it unchanged: third-party actions pinned to a full commit SHA, top-level `permissions: contents: read`, no `continue-on-error`, no `|| true`, no registry login, no push, no secrets other than `secrets.GITHUB_TOKEN`.

#### Scenario: Job present and plain

- **WHEN** the workflow is parsed
- **THEN** a job `data` exists, its steps include `pnpm --filter @paneloom/data test:integration`, and none of the forbidden constructs appears in it

#### Scenario: Other jobs unchanged

- **WHEN** the job names are listed
- **THEN** they are `check`, `integration`, `audit`, `image`, `manifests` and `data`

### Requirement: Test hygiene

Tests SHALL NOT write files outside a temporary directory, SHALL NOT print passwords or full connection strings, and SHALL NOT make network connections other than to the container they started.

#### Scenario: Output is clean

- **WHEN** the integration tests run and their output is searched
- **THEN** it contains none of `test-only-fx-owner`, `test-only-fx-reader`, `test-only-sb-writer`, `test-only-sb-reader` and no string starting with `postgres://` that includes a password
