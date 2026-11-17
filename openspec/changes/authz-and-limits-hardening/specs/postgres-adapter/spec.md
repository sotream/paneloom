## MODIFIED Requirements

### Requirement: Connect

`createPostgresAdapter().connect(config)` SHALL accept `{ url: string, schema?: string, maxConnections?: number }` and nothing else. `maxConnections` (default 4) SHALL be an integer from 1 to 100. `url` SHALL be a `postgres://` or `postgresql://` URL. `schema` (default `"public"`) SHALL be a string of 1 to 63 characters without NUL. Anything else SHALL reject with a `DataError` of code `invalid_config`, before any network access. The connection SHALL be established with a connect timeout of 10 seconds; failure to connect or to authenticate SHALL reject with code `connection_failed` within 15 seconds, and the schema SHALL be checked: a schema that does not exist or on which the role has no `USAGE` rejects with `invalid_config`. A pool of at most `maxConnections` sessions (4 by default) SHALL be used, so up to that many queries run concurrently on one connection.

#### Scenario: Connects

- **WHEN** `connect({ url: READER_URL, schema: "fx" })` is called
- **THEN** it resolves to a connection with `adapterType` `"postgres"`

#### Scenario: Invalid configuration

- **WHEN** `connect` is called with `{}`, `{ url: "mysql://u:p@h/db" }`, `{ url: "not a url" }`, `{ url: READER_URL, schema: "" }`, `{ url: READER_URL, schema: "a".repeat(64) }`, `{ url: READER_URL, extra: 1 }`, `{ url: READER_URL, maxConnections: 0 }` (or 101, 1.5, `"4"`), `{ url: 5 }`, or `null`
- **THEN** each call rejects with a `DataError` of code `invalid_config`

#### Scenario: Unknown schema

- **WHEN** `connect({ url: READER_URL, schema: "nope" })` is called
- **THEN** it rejects with code `invalid_config`

#### Scenario: Nothing listens

- **WHEN** `connect({ url: "postgres://u:pw-canary-1@127.0.0.1:1/db" })` is called
- **THEN** it rejects with code `connection_failed` within 15 seconds and neither `message` nor `JSON.stringify(error)` contains `pw-canary-1`, `127.0.0.1`, or `postgres://`

#### Scenario: Wrong password

- **WHEN** `connect` is called with the URL of `RE` but a wrong password `pw-canary-2`
- **THEN** it rejects with code `connection_failed` and the error text does not contain `pw-canary-2`

#### Scenario: Concurrent queries

- **GIVEN** an open connection
- **WHEN** four executions of `Q_COUNT` are started at once
- **THEN** all four resolve with `rows` `[{ "n": 12 }]`
