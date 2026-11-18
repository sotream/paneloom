## MODIFIED Requirements

### Requirement: Connect

`createMysqlAdapter().connect(config)` SHALL accept `{ url: string, schema?: string, ca?: string, maxConnections?: number }` and nothing else (any other key is `invalid_config`). `url` SHALL be a `mysql://` URL with a user, a host (a name or an address, never a socket path), an optional port (default 3306) and a database path of 1 to 64 characters; `schema` SHALL be absent or equal to the database of the URL (it is the database, see "The schema is the database"). Anything else SHALL reject with `invalid_config` before any network access. The only query parameter read from the URL SHALL be `sslmode` (`disable`, `no-verify`, `verify-full`; absent means no TLS for a stored URL; any other value or any other parameter is `invalid_config`). `ca` SHALL be accepted only with `verify-full` and SHALL be checked by `validateCaCertificate`.

The connection SHALL be established with a connect timeout of 10 seconds; failure to connect or to authenticate SHALL reject with `connection_failed` within 15 seconds, carrying `details.reason`. After connecting, the adapter SHALL detect the flavor with `SELECT VERSION()` (`mariadb` when the text contains `MariaDB`, otherwise `mysql`) and SHALL check that the database exists and is visible to the account (`information_schema.SCHEMATA`); otherwise it rejects with `invalid_config` and `details.reason` `schema_missing`. A pool of at most `maxConnections` sessions SHALL be used. The connect check SHALL be cut off after 10 seconds if the server stops answering after the handshake. The connection SHALL have `adapterType` `"mysql"` and an idempotent `close()`.

#### Scenario: Connects

- **WHEN** `connect({ url: READER_URL, schema: "fx" })` is called against each CI server
- **THEN** it resolves to a connection with `adapterType` `"mysql"`, and `describeSession().flavor` is `mysql` on MySQL and `mariadb` on MariaDB

#### Scenario: Invalid configuration

- **WHEN** `connect` is called with `{}`, `{ url: "postgres://u:p@h/db" }`, `{ url: "mariadb://u:p@h/db" }`, `{ url: "mysql://u:p@h" }`, `{ url: "mysql://u@h/db" }`, `{ url: "mysql://u:p@%2Ftmp%2Fm.sock/db" }`, `{ url: READER_URL, schema: "other" }`, `{ url: READER_URL, extra: 1 }`, `{ url: 5 }` and `null`
- **THEN** each call rejects with a `DataError` of code `invalid_config`

#### Scenario: Unknown database

- **WHEN** `connect` is called with a URL whose database does not exist, by an account that may see any name (the server's administrator)
- **THEN** it rejects with `connection_failed` and `details.reason` `database_missing`

#### Scenario: Unknown database, an account without rights

- **WHEN** `connect` is called with a URL whose database does not exist, by an account with no privilege on that name
- **THEN** it rejects with `connection_failed` and `details.reason` `auth_failed` (error 1044), on MySQL 8.4 and MariaDB 10.11 and 11.8

#### Scenario: Nothing listens

- **WHEN** `connect({ url: "mysql://u:pw-canary-1@127.0.0.1:1/db" })` is called
- **THEN** it rejects with `connection_failed` within 15 seconds and neither `message` nor `JSON.stringify(error)` contains `pw-canary-1`, `127.0.0.1` or `mysql://`

#### Scenario: A server that stops answering after the handshake

- **GIVEN** a TCP listener that completes the MySQL handshake and then never answers
- **WHEN** `connect` is called
- **THEN** it rejects within 15 seconds and no session stays open

#### Scenario: Concurrent queries

- **GIVEN** an open connection
- **WHEN** four executions of `Q_COUNT` are started at once
- **THEN** all four resolve with `rows` `[{ n: 12 }]`

### Requirement: Connection failures carry a reason

A `DataError` that `connect` rejects with because the connection could not be made SHALL carry `details.reason`, one of the ten reasons of `connectionReasons` (the list is the same for every adapter: the nine that exist plus `auth_unsupported`, which only the MySQL adapter produces), chosen only from the driver error's `code`, its `errno` and, where stated, its text. Nothing of the host, port, user, database, password, certificate or driver text SHALL be in the error, its `details` or its `message`. The mapping is:

| Source | Reason |
| --- | --- |
| Node codes `ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `ETIMEDOUT`, `ECONNRESET`, and the driver's own connect timeout | `host_unreachable` |
| `ER_ACCESS_DENIED_ERROR` (1045), `ER_DBACCESS_DENIED_ERROR` (1044), `ER_HOST_NOT_PRIVILEGED` (1130), `ER_ACCESS_DENIED_NO_PASSWORD_ERROR` (1698) | `auth_failed` |
| `ER_BAD_DB_ERROR` (1049), when the account may see the name | `database_missing` |
| The database not visible after connecting | `schema_missing` |
| `ER_SECURE_TRANSPORT_REQUIRED` (3159) | `ssl_required` |
| `HANDSHAKE_NO_SSL_SUPPORT` (the server does not announce TLS) | `ssl_unsupported` |
| `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `CERT_NOT_YET_VALID`, `CERT_UNTRUSTED`, `CERT_REVOKED`, `ERR_TLS_CERT_ALTNAME_INVALID` | `certificate_untrusted` |
| `ERR_SSL_*`, `ERR_OSSL_*` and a TLS handshake that fails otherwise | `ssl_failed` |
| `ER_PLUGIN_IS_NOT_LOADED` (1524), `ER_NOT_SUPPORTED_AUTH_MODE` (1251), and the driver's `AUTH_SWITCH_PLUGIN_ERROR` (its text: "Server requests authentication using unknown plugin <name>") | `auth_unsupported` |
| `ER_CON_COUNT_ERROR` (1040), `ER_USER_LIMIT_REACHED` (1226), `ER_HOST_IS_BLOCKED` (1129), anything not listed | `other` |

A database that does not exist is `database_missing` (1049) only for an account that can see the name. An account without a privilege on that name gets error 1044 (`ER_DBACCESS_DENIED_ERROR`) from MySQL and MariaDB, which maps to `auth_failed`: the server does not say whether such a database exists, and the adapter does not either.

For `auth_unsupported` the error SHALL also carry `details.plugin`, the name of the authentication plugin, when the driver's text names one: read from `unknown plugin <name>` and from `Plugin '<name>' is not loaded` and kept only if it matches `^[A-Za-z][A-Za-z0-9_]{0,63}$` (otherwise there is no `plugin`; error 1251 names none). Nothing else of the driver's text SHALL be kept. `connectionReasons` of `@paneloom/data` SHALL be extended with `auth_unsupported`, and the PostgreSQL adapter SHALL NOT produce it.

#### Scenario: Each reason against real servers

- **GIVEN** each CI server, an account `r`, a database `d`
- **WHEN** `connect` is called with a wrong password, a database that does not exist (by the administrator's account, which may see the name), port 1 on `127.0.0.1`, the host `nonexistent.invalid`, TLS requested against a server with TLS off, a self-signed certificate under `verify-full`, and (MySQL only) plaintext against a server with `require_secure_transport=ON`
- **THEN** the reasons are `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `ssl_unsupported`, `certificate_untrusted` and `ssl_required`

#### Scenario: Synthetic errors

- **WHEN** errors with the `code` and `errno` of every row above, and an unknown error, are classified
- **THEN** each gets the reason of its row and the unknown one gets `other`

#### Scenario: An authentication plugin the client does not implement

- **WHEN** errors for 1524 with the text "Plugin 'auth_ed25519' is not loaded", for `AUTH_SWITCH_PLUGIN_ERROR` with "Server requests authentication using unknown plugin client_ed25519", for 1251 with its fixed text, and for an unknown plugin whose name is `x; DROP` are classified
- **THEN** the reasons are all `auth_unsupported`, `details.plugin` is `auth_ed25519`, `client_ed25519`, absent and absent, and no other part of the text is kept

#### Scenario: A real account the driver cannot log in as

- **GIVEN** on MariaDB (the image has the plugin) an account created `IDENTIFIED VIA ed25519 USING PASSWORD('x')`
- **WHEN** `connect` is called with it
- **THEN** it rejects with `connection_failed`, `details.reason` `auth_unsupported` and a `details.plugin` that matches the pattern; the spike (task 2.1) records the plugin name the driver reports

#### Scenario: Nothing leaks

- **WHEN** `connect` fails against `mysql://user-canary:pw-canary-1@host-canary.invalid:1/db-canary`
- **THEN** `JSON.stringify(error)`, `error.message` and `error.details` contain none of the five canaries
