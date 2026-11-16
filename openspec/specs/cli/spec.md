# cli Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: The paneloom executable

The backend package SHALL expose one executable, `paneloom` (`bin` entry of `@paneloom/backend`, compiled to `dist/cli.js`), with the commands `serve`, `healthcheck` and `migrate`. With no command it SHALL behave as `serve`. An unknown command or unexpected argument SHALL print a usage text to stderr and exit `2`, writing nothing to stdout. `paneloom --help` and `paneloom -h` SHALL print the usage text, naming all three commands, to stdout and exit `0`. Exit codes SHALL be: `0` success, `1` runtime or configuration failure, `2` usage error.

#### Scenario: Default command

- **GIVEN** a valid environment
- **WHEN** `paneloom` is run with no arguments
- **THEN** it behaves as `paneloom serve` (a listener opens on `PORT`)

#### Scenario: Unknown command

- **WHEN** `paneloom frobnicate` is run
- **THEN** it exits `2`, stdout is empty and stderr contains `serve`, `healthcheck` and `migrate`

#### Scenario: Help

- **WHEN** `paneloom --help` is run
- **THEN** it exits `0` and stdout contains `serve`, `healthcheck` and `migrate`

### Requirement: Healthcheck command

`paneloom healthcheck [livez|readyz|startupz]` SHALL send `GET http://127.0.0.1:<PORT>/<target>` (default target `livez`, `PORT` default `8080`), wait at most 3 seconds, and exit `0` if and only if the response status is `200`; otherwise it SHALL exit `1`. It SHALL need no variable other than `PORT`, SHALL write nothing to stdout, and on failure SHALL write one line starting with `healthcheck failed` to stderr. An argument other than the three targets SHALL exit `2`. It SHALL NOT use `curl`, a shell or any binary other than Node.

#### Scenario: Healthy

- **GIVEN** the service is running on `PORT=8080`
- **WHEN** `paneloom healthcheck` is run
- **THEN** it exits `0` and stdout and stderr are empty

#### Scenario: Nothing listening

- **GIVEN** nothing listens on `PORT`
- **WHEN** `paneloom healthcheck` is run
- **THEN** it exits `1` within 5 seconds and stderr has one line starting with `healthcheck failed`

#### Scenario: Not ready

- **GIVEN** the service is running with an empty database and `AUTO_MIGRATE=false`
- **WHEN** `paneloom healthcheck readyz` is run
- **THEN** it exits `1`

#### Scenario: Liveness ignores the store

- **GIVEN** the service is running and the database is stopped
- **WHEN** `paneloom healthcheck` is run
- **THEN** it exits `0`

#### Scenario: Port from environment

- **GIVEN** the service runs with `PORT=9090` and the healthcheck is run with `PORT=9090`
- **WHEN** `paneloom healthcheck` is run
- **THEN** it exits `0`; with `PORT=9091` it exits `1`

#### Scenario: Slow answer

- **GIVEN** a server on `PORT` that accepts the connection and never answers
- **WHEN** `paneloom healthcheck` is run
- **THEN** it exits `1` after at least 2.5 and at most 5 seconds

#### Scenario: Unknown target

- **WHEN** `paneloom healthcheck bogus` is run
- **THEN** it exits `2`

### Requirement: Migrate is a separate command

`serve` SHALL NOT create, alter or drop any database object unless `AUTO_MIGRATE=true`. `paneloom migrate` (specified in `internal-store`) SHALL be the only other way the schema changes, and SHALL work without `serve` running.

#### Scenario: Serve leaves the schema alone

- **GIVEN** an empty database and `AUTO_MIGRATE` unset
- **WHEN** the service runs for 10 seconds and is stopped
- **THEN** the database still has no table in schema `public`

#### Scenario: Migrate without serve

- **GIVEN** an empty database and no running service
- **WHEN** `paneloom migrate` is run
- **THEN** it exits `0` and `schema_migrations` exists
