## ADDED Requirements

### Requirement: Connection failures carry a reason

A `DataError` that `connect` rejects with because the connection could not be made SHALL carry `details.reason`, one of `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `ssl_failed` or `other`, chosen only from the driver error's `code` and, to tell an SSL refusal from a wrong password, its text. `host_unreachable` SHALL be given for the codes `ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `ETIMEDOUT` and `ECONNRESET` and for the driver's connect timeout; `auth_failed` for the SQLSTATEs `28P01` and `28000` (unless the text says the server wants encryption) and for `42501` while connecting; `database_missing` for `3D000`; `ssl_required` for `28000` or `28P01` whose text says there is no encryption, SSL is off or SSL/TLS is required; `ssl_unsupported` for the driver's "The server does not support SSL connections"; `ssl_failed` for TLS handshake and certificate errors (`DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `ERR_TLS_CERT_ALTNAME_INVALID`, `ERR_SSL_*`); `schema_missing` for the rejection `invalid_config` that the schema check gives; `other` for everything else. The error's `code`, `message` and `sqlState` SHALL be unchanged (`connection_failed`, or `invalid_config` for the schema, or what `mapPgError` gives today, such as `permission_denied` for `42501`), `toJSON` SHALL NOT include `details`, and no part of the error, its `details` or its `message` SHALL contain the host, port, user, password, database or driver text.

#### Scenario: Each reason

- **GIVEN** a server with a role `r`, a database `d` and a schema `s`
- **WHEN** `connect` is called with a wrong password, a database that does not exist, port 1 on `127.0.0.1`, the host `nonexistent.invalid`, a schema that does not exist, and a schema the role has no `USAGE` on
- **THEN** the errors have `details.reason` `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `schema_missing` and `schema_missing`, and their `code` is `connection_failed` for the first four and `invalid_config` for the last two

#### Scenario: A server without SSL

- **GIVEN** a server without SSL and a connection that asks for TLS (`sslmode=no-verify` or `verify-full`)
- **WHEN** `connect` is called
- **THEN** the error has `details.reason` `ssl_unsupported`, and a self-signed certificate under `verify-full` has `ssl_failed`

#### Scenario: Synthetic errors

- **WHEN** errors with the codes and texts of the list above are classified
- **THEN** each gets its reason, an SSL refusal that is `28000` is `ssl_required` and one without the wording is `auth_failed`, and an unknown error is `other`

#### Scenario: Nothing leaks

- **WHEN** `connect` fails against `postgres://user-canary:pw-canary-1@host-canary.invalid:1/db-canary`
- **THEN** `JSON.stringify(error)`, `error.message` and `error.details` contain none of the five canaries
