# service-lifecycle Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Listener

`paneloom serve` SHALL listen on `0.0.0.0` at `PORT` before it connects to the store, so that the probes answer during start-up. After the listener is open it SHALL write one log line with `msg` equal to `listening` and a numeric `port` field.

#### Scenario: Reachable on all interfaces

- **GIVEN** the service runs in a container with its port published
- **WHEN** a client on the host sends `GET /livez` to the published port
- **THEN** the response is `200`

#### Scenario: Probes answer while the store is down

- **GIVEN** `DATABASE_URL` points to a host that does not answer
- **WHEN** a client sends `GET /livez` within 3 seconds of the process start
- **THEN** the response is `200`

#### Scenario: Port in use

- **GIVEN** another process already listens on `PORT`
- **WHEN** `paneloom serve` is started
- **THEN** it exits `1` within 5 seconds and the last line it wrote to stdout is a JSON log line with `level` `fatal`

### Requirement: Graceful shutdown

On `SIGTERM` or `SIGINT` the service SHALL: log `shutdown started` (field `signal` with the signal name); stop accepting new connections immediately; let requests that are already in progress finish and be answered in full; answer `GET /readyz` on connections that are still open with `503` and `{ "status": "shutting_down" }` while `/livez` keeps answering `200`; send `Connection: close` on responses it still writes; close its database connections; log `shutdown complete`; and exit `0`. If requests are still in progress when `SHUTDOWN_TIMEOUT` seconds have passed since the signal, it SHALL log `shutdown timeout` at level `error`, destroy the remaining connections, and exit `1`. A second signal during shutdown SHALL be ignored. With no requests in progress the process SHALL exit within 2 seconds of the signal.

#### Scenario: Idle shutdown

- **GIVEN** the service is ready and no request is in progress
- **WHEN** it receives `SIGTERM`
- **THEN** it exits `0` within 2 seconds, and its stdout contains log lines with `msg` `shutdown started` and `shutdown complete` in that order

#### Scenario: SIGINT

- **WHEN** an idle service receives `SIGINT`
- **THEN** it exits `0` within 2 seconds

#### Scenario: In-flight request is answered

- **GIVEN** a request `GET /readyz` is in progress, held by an `ACCESS EXCLUSIVE` lock on `schema_migrations` taken by another session
- **WHEN** the service receives `SIGTERM` while the request is waiting
- **THEN** the client still receives a complete HTTP response (not a reset), and the process exits `0` after that response, within `SHUTDOWN_TIMEOUT` seconds of the signal

#### Scenario: New connections are refused

- **GIVEN** the service received `SIGTERM` and a request is still in progress (as above)
- **WHEN** a client opens a new TCP connection to `PORT`
- **THEN** the connection is refused or closed without an HTTP response

#### Scenario: Open connection reports shutdown

- **GIVEN** a client holds an open keep-alive connection and a request is still in progress, and the service received `SIGTERM`
- **WHEN** the client sends `GET /readyz` on the open connection
- **THEN** the response is `503` with `{ "status": "shutting_down" }` and `Connection: close`, and `GET /livez` on a connection opened before the signal returns `200`

#### Scenario: Timeout

- **GIVEN** `SHUTDOWN_TIMEOUT=1` and a request `GET /readyz` held for 2 seconds by a lock on `schema_migrations`
- **WHEN** the service receives `SIGTERM`
- **THEN** it exits `1` between 1 and 2.5 seconds after the signal, and its stdout contains a log line with `msg` `shutdown timeout` and `level` `error`

#### Scenario: Double signal

- **GIVEN** the service is shutting down with a request in progress
- **WHEN** a second `SIGTERM` is sent
- **THEN** the process does not exit earlier than it would have with one signal

#### Scenario: Database sessions are closed

- **GIVEN** the service is ready and `pg_stat_activity` shows sessions with `application_name` `paneloom`
- **WHEN** the service is stopped with `SIGTERM` and exits `0`
- **THEN** `pg_stat_activity` shows no session with `application_name` `paneloom`

### Requirement: Fatal errors

An uncaught exception or unhandled promise rejection SHALL be logged as one JSON line with `level` `fatal` and the process SHALL exit `1`.

#### Scenario: Exit code

- **GIVEN** a failure the service cannot handle (for example the listener cannot be opened)
- **WHEN** the service terminates
- **THEN** the exit code is `1`
