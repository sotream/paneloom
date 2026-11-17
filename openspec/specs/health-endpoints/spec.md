# health-endpoints Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Probe response format

`GET` and `HEAD` on `/livez`, `/readyz` and `/startupz` SHALL be answered without authentication. Every response SHALL have `Content-Type: application/json; charset=utf-8` and `Cache-Control: no-store`. A `HEAD` response SHALL have the status and headers of the matching `GET` and an empty body. A query string SHALL be ignored. Any other method on these paths SHALL get `405` with `{ "error": "method_not_allowed" }` and `Allow: GET, HEAD`.

#### Scenario: Headers

- **WHEN** a client sends `GET /livez`
- **THEN** the response has `Content-Type: application/json; charset=utf-8` and `Cache-Control: no-store`

#### Scenario: HEAD

- **WHEN** a client sends `HEAD /livez`
- **THEN** the response is `200` with the same `Content-Type` and an empty body

#### Scenario: Wrong method

- **WHEN** a client sends `POST /readyz`
- **THEN** the response is `405` with `{ "error": "method_not_allowed" }` and `Allow: GET, HEAD`

#### Scenario: Query string

- **WHEN** a client sends `GET /livez?x=1`
- **THEN** the response is `200` with `{ "status": "ok" }`

### Requirement: Liveness

`GET /livez` SHALL respond `200` with `{ "status": "ok" }` whenever the process can answer HTTP, regardless of the state of the store, start-up or shutdown. It SHALL NOT touch the database.

#### Scenario: Store down

- **GIVEN** the service is running and the PostgreSQL server is stopped
- **WHEN** a client sends `GET /livez`
- **THEN** the response is `200` with `{ "status": "ok" }`

#### Scenario: Store unreachable at boot

- **GIVEN** the service was started while the database host does not answer
- **WHEN** a client sends `GET /livez`
- **THEN** the response is `200` with `{ "status": "ok" }`

### Requirement: Startup

`GET /startupz` SHALL respond `503` with `{ "status": "starting" }` until start-up has completed, and `200` with `{ "status": "started" }` afterwards. Start-up is complete when the first connection to the store has succeeded and, if `AUTO_MIGRATE=true`, migrations have been applied. Once complete it SHALL stay `200` until shutdown begins, also when the store later becomes unreachable.

#### Scenario: Store unreachable at boot

- **GIVEN** the service was started while the database host does not answer
- **WHEN** a client sends `GET /startupz`
- **THEN** the response is `503` with `{ "status": "starting" }`

#### Scenario: Store becomes reachable

- **GIVEN** the previous scenario and the database then becomes reachable
- **WHEN** a client polls `GET /startupz` for up to 15 seconds
- **THEN** it returns `200` with `{ "status": "started" }` without restarting the process

#### Scenario: Stays started

- **GIVEN** `/startupz` returned `200` and the database is then stopped
- **WHEN** a client sends `GET /startupz`
- **THEN** the response is `200` with `{ "status": "started" }`

#### Scenario: Migrations pending but not automatic

- **GIVEN** the database is reachable and empty and `AUTO_MIGRATE` is `false`
- **WHEN** a client polls `GET /startupz`
- **THEN** it returns `200` within 15 seconds

### Requirement: Readiness

`GET /readyz` SHALL run one query against `schema_migrations` with a time limit of 2 seconds and respond:

- `200` with `{ "status": "ready", "checks": { "store": "ok", "migrations": "ok" }, "degraded": [] }` when the query succeeds and every migration shipped with the application is recorded as applied;
- `503` with `{ "status": "not_ready", "checks": { "store": "ok", "migrations": "pending" } }` when the query succeeds but at least one shipped migration is not recorded (including when `schema_migrations` does not exist yet);
- `503` with `{ "status": "not_ready", "checks": { "store": "fail", "migrations": "unknown" } }` when the store cannot be reached, the query fails for another reason, or the 2 second limit is exceeded.

A database that has applied migrations the application does not ship (a newer schema) SHALL count as `migrations: "ok"`. The response SHALL NOT contain error messages, host names or SQL. Each call SHALL query the store again (no caching). In this group `degraded` is always an empty array.

#### Scenario: Ready

- **GIVEN** the database is migrated by `paneloom migrate`
- **WHEN** a client sends `GET /readyz`
- **THEN** the response is `200` with exactly `{ "status": "ready", "checks": { "store": "ok", "migrations": "ok" }, "degraded": [] }`

#### Scenario: Not migrated

- **GIVEN** the database is empty and `AUTO_MIGRATE` is `false`
- **WHEN** a client sends `GET /readyz`
- **THEN** the response is `503` with `{ "status": "not_ready", "checks": { "store": "ok", "migrations": "pending" } }`

#### Scenario: Automatic migration

- **GIVEN** the database is empty and `AUTO_MIGRATE=true`
- **WHEN** a client polls `GET /readyz` for up to 15 seconds
- **THEN** it returns `200` and `schema_migrations` has a row for version `1`

#### Scenario: Store down

- **GIVEN** the service was ready and the PostgreSQL server is stopped
- **WHEN** a client sends `GET /readyz`
- **THEN** the response arrives within 3 seconds and is `503` with `{ "status": "not_ready", "checks": { "store": "fail", "migrations": "unknown" } }`

#### Scenario: Recovery without restart

- **GIVEN** the previous scenario and the database is started again
- **WHEN** a client polls `GET /readyz` for up to 30 seconds
- **THEN** it returns `200` and the service process was not restarted

#### Scenario: Slow store

- **GIVEN** another session holds an `ACCESS EXCLUSIVE` lock on `schema_migrations`
- **WHEN** a client sends `GET /readyz`
- **THEN** the response arrives after at least 1.5 and at most 3.5 seconds and is `503` with `store: "fail"`

#### Scenario: Newer schema

- **GIVEN** a row with version `9999` is inserted into `schema_migrations` of a fully migrated database
- **WHEN** a client sends `GET /readyz`
- **THEN** the response is `200`

#### Scenario: No detail leaks

- **GIVEN** the database host is stopped
- **WHEN** a client sends `GET /readyz`
- **THEN** the body contains none of the database host name, the database user name, `ECONNREFUSED` or `SELECT`

### Requirement: Unknown routes and error format

Any path that is not defined by this change (including `/`, `/livez/` with a trailing slash and `/healthz`) SHALL get `404` with `{ "error": "not_found" }`. Every error response SHALL be JSON with `Content-Type: application/json; charset=utf-8` and SHALL NOT include a stack trace or internal message. An unexpected failure SHALL give `500` with `{ "error": "internal_error" }`.

#### Scenario: Unknown route

- **WHEN** a client sends `GET /` and `GET /healthz` and `GET /livez/`
- **THEN** each response is `404` with `{ "error": "not_found" }` and a JSON content type

#### Scenario: Malformed request

- **WHEN** a client sends a request line `GET /%zz HTTP/1.1`
- **THEN** the response is a `4xx` with a JSON body of the form `{ "error": string }` and no stack trace

### Requirement: The probes ignore the Host header

`GET` and `HEAD` of `/livez`, `/readyz` and `/startupz` SHALL answer as before whatever the `Host` header is, because an orchestrator calls a pod by its IP address. They are not exempt from anything else: they stay unauthenticated, and the deployment examples keep them off the public Ingress.

#### Scenario: A probe by pod IP

- **WHEN** `GET /readyz` is sent with `Host: 10.1.2.3:8080` to a ready service with `PUBLIC_URL` unset
- **THEN** the answer is `200`
