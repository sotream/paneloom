# secrets Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Encryption at rest

The connection URL of a `postgres` source SHALL be stored only in the column `sources.config_ciphertext` (text) as `v1.<iv>.<data>`, where `<iv>` is 12 random bytes and `<data>` is the AES-256-GCM ciphertext followed by the 16-byte tag, both base64url without padding, the key being the 32 bytes of `SECRET_KEY` and the additional authenticated data the UTF-8 bytes of the source id. Two encryptions of the same URL SHALL differ. No other column, log line, audit entry or response SHALL contain the URL, its user name or its password. A `csv` source has no secret; its `config_ciphertext` is `NULL`. A ciphertext that does not decrypt (wrong key, altered, moved to another row) SHALL make the source unusable: calls that need it answer `500` `{"error":"internal_error"}` and the log line names only the source id and `secret_decrypt_failed`.

#### Scenario: Not plaintext

- **GIVEN** a source registered with the URL `U` (user `reader`, password `PW`)
- **WHEN** every text column of every table of the internal store is searched for `U`, `reader:` and `PW`
- **THEN** none matches, and `sources.config_ciphertext` of that row starts with `v1.`

#### Scenario: Random IV

- **WHEN** the same URL is registered twice
- **THEN** the two `config_ciphertext` values differ

#### Scenario: Bound to its row

- **GIVEN** two sources A and B, and the `config_ciphertext` of A copied into the row of B
- **WHEN** `GET /api/v1/sources/<B>/schema` is called
- **THEN** the status is `500` `{"error":"internal_error"}`, and the process output contains `secret_decrypt_failed` and the id of B, and no URL part

#### Scenario: Wrong key

- **GIVEN** a source registered under key `K1`
- **WHEN** the service is restarted with another valid key and the source's schema is requested
- **THEN** the answer is `500` as above, and `GET /api/v1/sources` still lists the source

#### Scenario: Responses carry no credential

- **WHEN** the responses of `POST /api/v1/sources`, `GET /api/v1/sources` and `GET /api/v1/sources/<id>` for the source above are searched
- **THEN** none contains `PW`, `reader` as a credential, or the host and port of the URL
