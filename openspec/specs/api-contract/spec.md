# api-contract Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Shape of requests and answers

All routes of this change SHALL speak JSON (`application/json`), except the CSV upload. A body of a route that takes one SHALL be rejected with `415` `unsupported_media_type` when its content type is not JSON (a charset parameter is allowed), `400` `invalid_request` when it is not valid JSON or not an object, and `413` `payload_too_large` above 1 MiB. Error answers SHALL be `{ "error": "<code>", "message"?: string, "issues"?: [...] }` with a code from the closed list: `unauthorized`, `bad_request`, `invalid_request`, `unsupported_media_type`, `payload_too_large`, `not_found`, `method_not_allowed`, `source_not_found`, `source_key_taken`, `source_unreachable`, `source_in_use`, `csv_disabled`, `csv_invalid`, `dashboard_not_found`, `widget_not_found`, `version_not_found`, `version_conflict`, `invalid_dashboard`, `query_rejected`, `query_timeout`, `internal_error`. Messages SHALL be plain English, SHALL NOT include URLs, credentials, stack traces, SQL or file content. Every answer SHALL carry `x-request-id` and `cache-control: no-store` (group 1). Unexpected failures SHALL be `500` `internal_error`; the log line has the request id and the error name only.

#### Scenario: Content type

- **WHEN** `PUT /api/v1/settings` is sent with `text/plain`, with a JSON body `[]`, with `{`, and with a 1 MiB + 1 byte body
- **THEN** the statuses are `415`, `400`, `400`, `413` and the codes as above

#### Scenario: Closed code list

- **WHEN** every answer of the other scenarios of this change with a 4xx or 5xx status is collected
- **THEN** each `error` is in the list above, and each body has no key other than `error`, `message`, `issues` and the documented extras (`currentVersion`)

#### Scenario: Internal errors are opaque

- **GIVEN** the internal store is stopped
- **WHEN** `GET /api/v1/sources` is sent
- **THEN** the status is `500` `{"error":"internal_error"}` with no message, and the log line has no SQL, no host and no password

### Requirement: OpenAPI document

`GET /api/v1/openapi.json` SHALL answer `200` `application/json` with an OpenAPI 3.1 document: `info.title` `Paneloom API`, `info.version` the package version, `servers` empty, a `bearerAuth` security scheme applied to every operation except the document itself, and one operation for each route of this change (`/api/v1/session`, `/api/v1/sources`, `/api/v1/sources/{id}`, `/api/v1/sources/csv`, `/api/v1/sources/{id}/schema`, `/api/v1/settings`, `/api/v1/dashboards`, `/api/v1/dashboards/{id}`, `/api/v1/dashboards/{id}/versions`, `/api/v1/dashboards/{id}/versions/{version}`, `/api/v1/dashboards/{id}/revert`, `/api/v1/dashboards/{id}/widgets/{widgetId}/run`, `/api/v1/dashboards/{id}/widgets/{widgetId}/edit`, `/api/v1/generate`, `/api/v1/runs`, `/api/v1/openapi.json`) with its methods, parameters, request body schema and the status codes of this change. No operation SHALL exist for a route the service does not serve, and every route of the service under `/api/v1` SHALL be documented. The document SHALL contain no secret and no environment value. `docs/api.md` SHALL describe the same routes.

#### Scenario: Paths

- **WHEN** the document is fetched
- **THEN** `openapi` starts with `3.1`, `paths` has exactly the 16 paths above, and every operation except `GET /api/v1/openapi.json` lists `bearerAuth`

#### Scenario: Documented equals served

- **WHEN** for every path and method of the document a request is sent with the credential and a deliberately invalid body or unknown id
- **THEN** none answers `404` `not_found` or `405` (a `404` with a resource code such as `source_not_found` is fine), and the methods the document does not list answer `405` or `404`

#### Scenario: Docs name the routes

- **WHEN** `docs/api.md` is read
- **THEN** each of the 16 paths appears in it

### Requirement: Existing behaviour is kept

The probes, graceful shutdown, readiness, logging format, `migrate` command and the migration `0001` of group 1 SHALL behave as before. Migration `0002` SHALL be forward-only, SHALL apply to a store at `0001` with data, and SHALL leave `store_info` untouched. `/readyz` SHALL answer `503` while `0002` is pending and `200` once it is applied. A request in flight at shutdown SHALL finish as in group 1 (a running generation counts as in flight and is cancelled when the shutdown timeout is reached).

#### Scenario: Migration

- **GIVEN** a store migrated to `0001`
- **WHEN** `paneloom migrate` is run
- **THEN** `0002` is applied, `schema_migrations` lists versions 1 and 2, `store_info` has its one row, and `/readyz` is `200` after `serve` starts

#### Scenario: Pending

- **GIVEN** a store at `0001` and `serve` started without `AUTO_MIGRATE`
- **WHEN** `/readyz` is read
- **THEN** it is `503` with `migrations` `"pending"`, and `/api/v1/session` still answers `401` without a credential

#### Scenario: Shutdown during generation

- **GIVEN** a generation in progress against a fake that holds the answer
- **WHEN** the process receives `SIGTERM`
- **THEN** `/readyz` turns `503`, and the process exits `0` within `SHUTDOWN_TIMEOUT` seconds plus 2 seconds, the generation answered or its connection closed

### Requirement: Headers of JSON answers

Every answer of the service SHALL carry `x-content-type-options: nosniff`. Every answer whose `content-type` is `application/json` (the API, the probes, the error answers, the `404` and `405` answers) SHALL carry `content-security-policy: default-src 'none'; frame-ancestors 'none'`. The page `/` and `/index.html` keeps its own policy (see `static-serving`). When `PUBLIC_URL` is an `https://` address, every answer SHALL carry `strict-transport-security: max-age=31536000`; with no `PUBLIC_URL`, or an `http://` one, it SHALL NOT.

#### Scenario: JSON answers

- **WHEN** `GET /livez`, `GET /api/v1/openapi.json`, an unknown path and `POST /livez` are sent
- **THEN** each answer has `x-content-type-options: nosniff` and the CSP above

#### Scenario: HSTS

- **GIVEN** `PUBLIC_URL=https://paneloom.example.com`, and then `PUBLIC_URL=http://127.0.0.1:8080`
- **WHEN** any route is called
- **THEN** the first answers carry `strict-transport-security: max-age=31536000` and the second do not
