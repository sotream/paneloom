## MODIFIED Requirements

### Requirement: Test a connection

`POST /api/v1/sources/test` SHALL require the `admin` role and take the connection part of the body of `POST /api/v1/sources` in the field form only: `host`, `database`, `user` and `password` (required), `port`, `sslmode`, `schema` and `caCertificate` (optional, validated as above) and optionally `type` (`"postgres"`). A body with `url` SHALL be `400` `invalid_request` with the issue "Send the separate fields here: host, database, user and password." at `/url`, before any connection is made; `name`, `key`, `currency` and any other key are `400` (unknown key). It SHALL connect through the `postgres` adapter, introspect the schema with the defaults (no samples, no values), close the connection, and answer `200` `{ "ok": true, "tables": <n> }` (`n` the number of tables, views and materialized views the role can read in the schema, and `"truncated": true` beside it when the introspection was cut),, and `"capabilities": { "estimate": false }` beside it under the same rule as the source view: when the deployment's cost guard is on (`QUERY_MAX_COST` or `QUERY_MAX_ESTIMATED_ROWS` is not `0`, see `query-cost-guard`) and the adapter of the type cannot estimate its queries, and absent in every other case; the rule is the one of "The source view says when the cost guard cannot check a source" of `mysql-adapter`, it is the same for every `type`, and the answer carries nothing else about the plan or the server), or `422` `source_unreachable` with a `reason` exactly as `POST /api/v1/sources` does. It SHALL NOT write a row to `sources`, encrypt anything or write an audit entry; it SHALL write one `info` log line holding the actor id, the outcome, the reason and the duration, and never the host, port, user, database, password, certificate or URL. The whole probe SHALL end within 20 seconds: when it does not, the connection SHALL be closed and the answer SHALL be `422` with `reason` `other`. The route SHALL count against `RATE_LIMIT_SOURCE_TEST` and `RATE_LIMIT_SOURCE_TEST_GLOBAL` (see `rate-limits`). No answer, issue or log line SHALL contain a value of the request or the driver's text. Methods other than `POST` SHALL answer `405`.

#### Scenario: A working connection

- **GIVEN** the fixture database with 3 readable tables
- **WHEN** an admin posts its fields to `/api/v1/sources/test`
- **THEN** the answer is `200` `{ "ok": true, "tables": 3 }`, `sources` and `audit` have the same number of rows as before, and `GET /api/v1/sources` is unchanged

#### Scenario: The URL form is not accepted

- **WHEN** an admin posts `{ url: <the fixture URL> }`, and `{ url, host, database, user, password }`
- **THEN** both answers are `400` `invalid_request` with the issue "Send the separate fields here: host, database, user and password." at `/url`, and no connection was made

#### Scenario: A failure

- **WHEN** an admin posts the fields of a database with a wrong password, an unknown database, a closed port and an unknown schema
- **THEN** the answers are `422` `source_unreachable` with the reasons `auth_failed`, `database_missing`, `host_unreachable` and `schema_missing`, and nothing was stored

#### Scenario: With a CA certificate

- **GIVEN** a server with a self-signed certificate
- **WHEN** an admin posts its fields with `sslmode` omitted and no `caCertificate`, and then with `caCertificate` the PEM of its certificate
- **THEN** the first answer is `422` with `reason` `certificate_untrusted` and the second is `200`, and neither answer nor the log contains the PEM

#### Scenario: Not an admin

- **WHEN** an `editor` and a `viewer` post a body that is not JSON to the route
- **THEN** both answers are `403` `forbidden`, before the body is read

#### Scenario: The connection part only

- **WHEN** the body has `name` or `key` or `currency`
- **THEN** the answer is `400` `invalid_request` with the issue "Unknown key." at that path

#### Scenario: A server that never answers

- **GIVEN** a TCP listener that accepts the connection and sends nothing
- **WHEN** its address is tested
- **THEN** the answer is `422` with `reason` `other` within 21 seconds and the listener sees the connection closed

#### Scenario: Nothing leaks

- **GIVEN** the canaries `host-canary.invalid`, `user-canary` and `pw-canary-9`
- **WHEN** a test with them fails and the log output and the answer are searched
- **THEN** none contains a canary or `postgres`

#### Scenario: The test answer says when the cost guard cannot check the source

- **GIVEN** `QUERY_MAX_COST` `1000000` and a type whose adapter has no `estimate`
- **WHEN** an admin posts the fields of such a source to `/api/v1/sources/test`
- **THEN** the answer is `200` `{ "ok": true, "tables": <n>, "capabilities": { "estimate": false } }`; with `QUERY_MAX_COST` `0` and `QUERY_MAX_ESTIMATED_ROWS` `0`, or for a type whose adapter can estimate, the answer has no `capabilities`
