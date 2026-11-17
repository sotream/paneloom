## MODIFIED Requirements

### Requirement: Connect

`createPostgresAdapter().connect(config)` SHALL accept `{ url: string, schema?: string, ca?: string }` and nothing else. `url` SHALL be a `postgres://` or `postgresql://` URL. `schema` (default `"public"`) SHALL be a string of 1 to 63 characters without NUL. `ca` SHALL be a CA certificate as "The TLS settings are explicit" says. Anything else SHALL reject with a `DataError` of code `invalid_config`, before any network access. The connection SHALL be established with a connect timeout of 10 seconds; failure to connect or to authenticate SHALL reject with code `connection_failed` within 15 seconds, and the schema SHALL be checked: a schema that does not exist or on which the role has no `USAGE` rejects with `invalid_config`. A pool of at most 4 sessions SHALL be used, so up to 4 queries run concurrently on one connection.

#### Scenario: Connects

- **WHEN** `connect({ url: READER_URL, schema: "fx" })` is called
- **THEN** it resolves to a connection with `adapterType` `"postgres"`

#### Scenario: Invalid configuration

- **WHEN** `connect` is called with `{}`, `{ url: "mysql://u:p@h/db" }`, `{ url: "not a url" }`, `{ url: READER_URL, schema: "" }`, `{ url: READER_URL, schema: "a".repeat(64) }`, `{ url: READER_URL, extra: 1 }`, `{ url: 5 }`, `{ url: READER_URL, ca: 5 }`, `{ url: READER_URL, ca: "not a certificate" }`, or `null`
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

### Requirement: Connection failures carry a reason

A `DataError` that `connect` rejects with because the connection could not be made SHALL carry `details.reason`, one of `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `certificate_untrusted`, `ssl_failed` or `other`, chosen only from the driver error's `code` and, to tell an SSL refusal from a wrong password, its text. `host_unreachable` SHALL be given for the codes `ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `ETIMEDOUT` and `ECONNRESET` and for the driver's connect timeout; `auth_failed` for the SQLSTATEs `28P01` and `28000` (unless the text says the server wants encryption) and for `42501` while connecting; `database_missing` for `3D000`; `ssl_required` for `28000` or `28P01` whose text says there is no encryption, SSL is off or SSL/TLS is required; `ssl_unsupported` for the driver's "The server does not support SSL connections"; `certificate_untrusted` for the certificate verification codes `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `CERT_NOT_YET_VALID`, `CERT_UNTRUSTED`, `CERT_REVOKED` and `ERR_TLS_CERT_ALTNAME_INVALID`; `ssl_failed` for any other TLS handshake error (`ERR_SSL_*`, `ERR_OSSL_*`, "There was an error establishing an SSL connection"); `schema_missing` for the rejection `invalid_config` that the schema check gives; `other` for everything else. The error's `code`, `message` and `sqlState` SHALL be unchanged (`connection_failed`, or `invalid_config` for the schema, or what `mapPgError` gives today, such as `permission_denied` for `42501`), `toJSON` SHALL NOT include `details`, and no part of the error, its `details` or its `message` SHALL contain the host, port, user, password, database, certificate or driver text.

#### Scenario: Each reason

- **GIVEN** a server with a role `r`, a database `d` and a schema `s`
- **WHEN** `connect` is called with a wrong password, a database that does not exist, port 1 on `127.0.0.1`, the host `nonexistent.invalid`, a schema that does not exist, and a schema the role has no `USAGE` on
- **THEN** the errors have `details.reason` `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `schema_missing` and `schema_missing`, and their `code` is `connection_failed` for the first four and `invalid_config` for the last two

#### Scenario: A server without SSL

- **GIVEN** a server without SSL and a connection that asks for TLS (`sslmode=no-verify` or `verify-full`)
- **WHEN** `connect` is called
- **THEN** the error has `details.reason` `ssl_unsupported`

#### Scenario: A certificate that is not trusted

- **GIVEN** a server with a self-signed certificate
- **WHEN** `connect` is called with `sslmode=verify-full` and no `ca`, with `ca` the certificate of another authority, and with `ca` the server's own certificate and a host the certificate does not name
- **THEN** the first two errors have `details.reason` `certificate_untrusted`, the third too, and with the right `ca` and a host it names the connection is made

#### Scenario: Synthetic errors

- **WHEN** errors with the codes and texts of the list above are classified
- **THEN** each gets its reason, an SSL refusal that is `28000` is `ssl_required` and one without the wording is `auth_failed`, each certificate code gives `certificate_untrusted`, an `ERR_SSL_*` code gives `ssl_failed`, and an unknown error is `other`

#### Scenario: Nothing leaks

- **WHEN** `connect` fails against `postgres://user-canary:pw-canary-1@host-canary.invalid:1/db-canary`
- **THEN** `JSON.stringify(error)`, `error.message` and `error.details` contain none of the five canaries

## ADDED Requirements

### Requirement: The TLS settings are explicit

The adapter SHALL give the driver its TLS settings as the `ssl` option of the client configuration and SHALL NOT pass the URL's query to the driver's URL parser, which would read certificate files named in it and would override an `ssl` option with its own. The URL's `sslmode` SHALL be read by the adapter: `disable` is `ssl: false`; `no-verify` is `ssl: { rejectUnauthorized: false }`; `verify-full` is `ssl: { rejectUnauthorized: true }` with the host name checked; a value stored by an earlier version, `require`, `prefer` or `verify-ca`, is `verify-full` (what the driver does today, kept in the adapter so a later driver version cannot change it); an absent value is `ssl: false` (a stored URL that has none connects as it did). `ca`, when given, SHALL be one to 256 PEM certificates (the rule of `caCertificate` in `sources-api`, checked by one function that the backend uses too) and SHALL be given to the driver as `ssl.ca`, so that the certificates are the only authorities trusted for this connection; it SHALL be refused with `invalid_config` when the mode is not `verify-full` (or its stored equivalents). The `ssl` object SHALL hold only `rejectUnauthorized` and, when given, `ca` (the driver copies the whole object into its TLS options, so a `host`, `servername`, `cert` or `key` in it would reach the handshake). The configuration SHALL have no `connectionString` key, because the driver lets a parsed connection string override an `ssl` option. An IPv6 host SHALL be given to the driver without brackets. The same settings SHALL be used by the pool and by the connection that cancels a statement. The adapter SHALL give the driver the host, port (5432 when the URL has none), user, password and database explicitly, and a password through a function that always returns a string (never `undefined`), so that the driver reads no `PG*` environment variable (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGSSLMODE`, `PGSSLROOTCERT`, `PGSSLCERT`, `PGSSLKEY` and the rest) and no `.pgpass` file: a URL without a password sends an empty one, a URL without a user or without a host, or with a percent escape that does not decode (`%zz`), rejects with `invalid_config`, a URL without a database uses the user name, as `libpq` does. A host that, percent-decoded, starts with `/` (a Unix socket) SHALL reject with `invalid_config`, and the URL's `host`, `hostaddr`, `sslrootcert`, `sslcert`, `sslkey` and `sslcrl` parameters SHALL be ignored. The adapter SHALL read no file because of anything in the URL.

#### Scenario: The modes

- **WHEN** the client configuration is built from URLs with `sslmode` `disable`, `no-verify`, `verify-full`, `require`, `prefer`, `verify-ca` and none
- **THEN** `ssl` is `false`, `{ rejectUnauthorized: false }`, `{ rejectUnauthorized: true }`, the same as `verify-full` three times, and `false`

#### Scenario: The CA is the only authority

- **GIVEN** a server whose certificate is signed by a public authority that Node trusts, and `ca` the certificate of another authority
- **WHEN** `connect` is called with `sslmode=verify-full`
- **THEN** it rejects with `details.reason` `certificate_untrusted`

#### Scenario: The CA reaches the cancelling connection

- **WHEN** the configuration of the pool and the configuration used to cancel a statement are read
- **THEN** both carry the same `ssl`

#### Scenario: Not the environment

- **GIVEN** a process with `PGPASSWORD`, `PGUSER`, `PGHOST`, `PGDATABASE`, `PGSSLMODE=disable` and `PGSSLROOTCERT=/etc/passwd`, and a fake server that records what it is sent
- **WHEN** `connect({ url: "postgres://u@127.0.0.1:<port>/db?sslmode=verify-full" })` is called
- **THEN** the server sees the user `u`, the database `db`, an SSL request, and an empty password, and never a value of the environment, and no file was read

#### Scenario: Sockets and file parameters

- **WHEN** `connect` is called with `postgres://u:p@%2Ftmp/db`, `postgres://u:p@h/db?host=/tmp`, `postgres://u:p@h/db?sslrootcert=/etc/passwd` and `postgres://:p@h/db`
- **THEN** the first and the last reject with `invalid_config` before any network access, the second connects to `h`, not to the socket, and the third reads no file

#### Scenario: The shape of the configuration

- **WHEN** the client configuration is built from `postgres://u:pw@[::1]:5432/db?sslmode=verify-full` with a `ca`, and from the same URL with `sslmode=no-verify`
- **THEN** `host` is `::1` (no brackets), the configuration has no `connectionString` key, and `ssl` has exactly the keys `rejectUnauthorized` and `ca` (the second case only `rejectUnauthorized`)

#### Scenario: A bad percent escape

- **WHEN** `connect` is called with a URL whose password holds `%zz` and with one whose user ends in a lone `%`
- **THEN** each rejects with `invalid_config` before any network access, and the password function is never given a chance to return `undefined`

#### Scenario: An IP host and the certificate

- **GIVEN** a TLS server whose self-signed certificate has only a DNS name in its subject alternative names, and a second one whose certificate has an IP address in them
- **WHEN** `connect` is called with the IP address as the host, `sslmode=verify-full` and the certificate as `ca`
- **THEN** the first rejects with `details.reason` `certificate_untrusted` and the second connects (the IPv6 address of the server too, when the test host has one)

#### Scenario: A CA with a mode that does not verify

- **WHEN** `connect` is called with a valid `ca` and `sslmode=no-verify`, and with `sslmode=disable`
- **THEN** both reject with `invalid_config`
