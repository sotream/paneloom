# structured-logging Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: JSON lines on stdout

While running, the service SHALL write logs only to stdout, one JSON object per line, UTF-8. Every line SHALL be a JSON object with `level` (one of `fatal`, `error`, `warn`, `info`, `debug`, `trace` as a string label), `time` (ISO 8601 UTC with milliseconds, for example `2026-10-27T12:00:00.000Z`) and `msg` (string). The service SHALL NOT write log files, and SHALL NOT write anything to stdout that is not such a line. Stderr is reserved for the configuration and usage messages of the `cli` and `runtime-configuration` specs.

#### Scenario: Every line parses

- **GIVEN** the service ran for a few seconds, served a few requests and was stopped with `SIGTERM`
- **WHEN** its stdout is split into lines
- **THEN** every line parses as a JSON object with string `level`, `time` matching `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$` and string `msg`

#### Scenario: Nothing on stderr when healthy

- **WHEN** the service runs normally for 5 seconds
- **THEN** stderr is empty

#### Scenario: No log files

- **GIVEN** the image runs with `--read-only` and no writable mounts
- **WHEN** the service logs and serves requests
- **THEN** it keeps running and answers `GET /livez` with `200` (it needs no writable path to log)

### Requirement: Log level

`LOG_LEVEL` SHALL filter output: lines below the configured level SHALL NOT appear, and `silent` SHALL suppress all log lines.

#### Scenario: Info hides debug

- **GIVEN** `LOG_LEVEL=info`
- **WHEN** a client sends `GET /livez`
- **THEN** no log line about that request appears

#### Scenario: Debug shows probes

- **GIVEN** `LOG_LEVEL=debug`
- **WHEN** a client sends `GET /livez`
- **THEN** a line with `msg` `request completed`, `path` `/livez` and `statusCode` `200` appears

#### Scenario: Silent

- **GIVEN** `LOG_LEVEL=silent`
- **WHEN** the service starts, serves a request and shuts down
- **THEN** stdout is empty

### Requirement: Request log line

For every request, after the response is sent, the service SHALL write one line with `msg` `request completed` and the fields `reqId` (string), `method` (string), `path` (string, the URL path without the query string), `statusCode` (number) and `durationMs` (number). The level SHALL be `debug` for `/livez`, `/readyz` and `/startupz`, `error` for any other request that ends with a status of 500 or above, and `info` otherwise. The line SHALL NOT contain request headers, request bodies or query strings. Every response SHALL carry an `X-Request-Id` header equal to the `reqId` of its log line; the service SHALL generate it and SHALL NOT trust an incoming `X-Request-Id`.

#### Scenario: Unknown route is logged

- **GIVEN** `LOG_LEVEL=info`
- **WHEN** a client sends `GET /nope?token=abc`
- **THEN** a line appears with `msg` `request completed`, `method` `GET`, `path` `/nope`, `statusCode` `404`, a numeric `durationMs`, and the line does not contain `token` or `abc`

#### Scenario: Request id

- **WHEN** a client sends `GET /nope` with the header `X-Request-Id: client-supplied`
- **THEN** the response header `X-Request-Id` is not `client-supplied`, and the log line for the request has `reqId` equal to that response header

#### Scenario: Headers are not logged

- **WHEN** a client sends `GET /nope` with `Authorization: Bearer header-canary` and `Cookie: c=cookie-canary`
- **THEN** stdout contains neither `header-canary` nor `cookie-canary`

### Requirement: Readiness transitions

The service SHALL log a line with `msg` `readiness changed` at level `warn`, with a boolean field `ready`, each time the result of a `/readyz` call differs from the previous call's, and SHALL NOT log it when the result is unchanged. The first call after start only establishes the baseline and SHALL NOT log it.

#### Scenario: Flip and recover

- **GIVEN** `/readyz` has returned `200` and the database is then stopped
- **WHEN** a client calls `GET /readyz` twice, then the database is restarted and the client calls it until it returns `200`
- **THEN** stdout contains exactly one `readiness changed` line with `ready` `false` and later one with `ready` `true` for these calls

### Requirement: Secret hygiene

No log line, stdout or stderr output of any command SHALL contain the password part of `DATABASE_URL`, or the whole `DATABASE_URL`, including at `LOG_LEVEL=trace` and when the database connection fails.

#### Scenario: Connection failure

- **GIVEN** `DATABASE_URL=postgres://paneloom:pw-canary-9f2@127.0.0.1:1/paneloom` (nothing listens) and `LOG_LEVEL=trace`
- **WHEN** the service runs for 10 seconds and is stopped
- **THEN** neither stdout nor stderr contains `pw-canary-9f2`

#### Scenario: Migrate failure

- **GIVEN** the same `DATABASE_URL`
- **WHEN** `paneloom migrate` is run and fails
- **THEN** neither stdout nor stderr contains `pw-canary-9f2`
