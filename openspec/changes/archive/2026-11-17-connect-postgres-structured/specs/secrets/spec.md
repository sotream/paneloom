## ADDED Requirements

### Requirement: Separate connection fields are not stored separately

When a `postgres` source is registered with the fields `host`, `port`, `database`, `user`, `password` and `sslmode` (see `sources-api`), the service SHALL store only the URL it assembled from them, encrypted as "Encryption at rest" says, and SHALL keep no field, no copy of the password and no part of the URL in any column, log line, audit entry, metric label, error or response. The routes `POST /api/v1/sources` and `POST /api/v1/sources/test` SHALL log no request body, and the validation messages of their `400` answers SHALL NOT contain a value of the request. A probe that is not stored (`POST /api/v1/sources/test`) SHALL leave no trace of its values anywhere in the store.

#### Scenario: Not plaintext

- **GIVEN** a source registered with the fields (user `user-canary`, password `pw-canary`, host `host-canary.test`, database `db-canary`)
- **WHEN** every text column of every table of the internal store is searched for `pw-canary`, `user-canary` and `host-canary.test`
- **THEN** none matches (the name of the source aside), and `sources.config_ciphertext` of that row starts with `v1.`

#### Scenario: A test leaves nothing

- **WHEN** `POST /api/v1/sources/test` is called with the same fields, successfully and with a wrong password, and the store and the process output are searched for `pw-canary`, `user-canary` and `host-canary.test`
- **THEN** none matches and no table has a new row

#### Scenario: Responses carry no credential

- **WHEN** the responses of `POST /api/v1/sources` and `POST /api/v1/sources/test` (success, `400` and `422`) are searched
- **THEN** none contains `pw-canary`, `user-canary`, `host-canary.test` or the port
