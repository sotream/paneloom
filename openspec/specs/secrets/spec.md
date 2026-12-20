# secrets Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Encryption at rest

The connection URL of a `postgres` source SHALL be stored only in the column `sources.config_ciphertext` (text) as `v2.<kid>.<iv>.<data>` (see "A stored value names its key"), where `<iv>` is 12 random bytes and `<data>` is the AES-256-GCM ciphertext followed by the 16-byte tag, both base64url without padding, the key being the 32 bytes of `SECRET_KEY` and the additional authenticated data the UTF-8 bytes of the source id. Two encryptions of the same URL SHALL differ. No other column, log line, audit entry or response SHALL contain the URL, its user name or its password. A `csv` source has no secret; its `config_ciphertext` is `NULL`. A ciphertext that does not decrypt with the current or the previous key (wrong key, altered, moved to another row) SHALL make the source unusable: calls that need it answer `500` `{"error":"internal_error"}` and the log line names only the source id and `secret_decrypt_failed`.

#### Scenario: Not plaintext

- **GIVEN** a source registered with the URL `U` (user `reader`, password `PW`)
- **WHEN** every text column of every table of the internal store is searched for `U`, `reader:` and `PW`
- **THEN** none matches, and `sources.config_ciphertext` of that row starts with `v2.`

#### Scenario: Random IV

- **WHEN** the same URL is registered twice
- **THEN** the two `config_ciphertext` values differ

#### Scenario: Bound to its row

- **GIVEN** two sources A and B, and the `config_ciphertext` of A copied into the row of B
- **WHEN** `GET /api/v1/sources/<B>/schema` is called
- **THEN** the status is `500` `{"error":"internal_error"}`, and the process output contains `secret_decrypt_failed` and the id of B, and no URL part

#### Scenario: Wrong key

- **GIVEN** a source registered under key `K1`
- **WHEN** the service is restarted with another valid key and no `SECRET_KEY_PREVIOUS`, and the source's schema is requested
- **THEN** the answer is `500` as above, and `GET /api/v1/sources` still lists the source

#### Scenario: Responses carry no credential

- **WHEN** the responses of `POST /api/v1/sources`, `GET /api/v1/sources` and `GET /api/v1/sources/<id>` for the source above are searched
- **THEN** none contains `PW`, `reader` as a credential, or the host and port of the URL

### Requirement: Separate connection fields are not stored separately

When a `postgres` source is registered with the fields `host`, `port`, `database`, `user`, `password` and `sslmode` (see `sources-api`), the service SHALL store only the URL it assembled from them, encrypted as "Encryption at rest" says, and SHALL keep no field, no copy of the password and no part of the URL in any column, log line, audit entry, metric label, error or response. The routes `POST /api/v1/sources` and `POST /api/v1/sources/test` SHALL log no request body, and the validation messages of their `400` answers SHALL NOT contain a value of the request (the CA certificate included). A probe that is not stored (`POST /api/v1/sources/test`) SHALL leave no trace of its values anywhere in the store.

#### Scenario: Not plaintext

- **GIVEN** a source registered with the fields (user `user-canary`, password `pw-canary`, host `host-canary.test`, database `db-canary`)
- **WHEN** every text column of every table of the internal store is searched for `pw-canary`, `user-canary` and `host-canary.test`
- **THEN** none matches (the name of the source aside), and `sources.config_ciphertext` of that row starts with `v2.`

#### Scenario: A test leaves nothing

- **WHEN** `POST /api/v1/sources/test` is called with the same fields, successfully and with a wrong password, and the store and the process output are searched for `pw-canary`, `user-canary` and `host-canary.test`
- **THEN** none matches and no table has a new row

#### Scenario: Responses carry no credential

- **WHEN** the responses of `POST /api/v1/sources` and `POST /api/v1/sources/test` (success, `400` and `422`) are searched
- **THEN** none contains `pw-canary`, `user-canary`, `host-canary.test` or the port

### Requirement: The CA certificate is encrypted too

The CA certificate of a `postgres` source SHALL be stored only in the column `sources.ca_ciphertext` (text), sealed like `config_ciphertext` (`v2.<kid>.<iv>.<data>`, AES-256-GCM, the 32 bytes of `SECRET_KEY`, a fresh 12-byte IV) with the additional authenticated data `<source id>:ca` (the UTF-8 bytes of the id, a colon and `ca`), so that a ciphertext of this column cannot be moved into `config_ciphertext` of the same row or the other way round, nor into another row. A certificate is public data; it is sealed because it is part of the connection that an admin entered and because the store then holds nothing of a connection in clear. No other column, log line, audit entry, metric label, error or response SHALL contain the certificate or a line of it. A ciphertext that does not decrypt SHALL make the source unusable exactly as "Encryption at rest" says (`500` `internal_error`, the log line naming only the source id and `secret_decrypt_failed`).

#### Scenario: Not plaintext

- **GIVEN** a source registered with a `caCertificate` whose base64 body contains the marker `CAcanary`
- **WHEN** every text column of every table of the internal store is searched for `CAcanary` and for `BEGIN CERTIFICATE`
- **THEN** none matches, and `sources.ca_ciphertext` of that row starts with `v2.`

#### Scenario: Random IV

- **WHEN** the same certificate is registered twice
- **THEN** the two `ca_ciphertext` values differ

#### Scenario: Bound to its column and its row

- **GIVEN** two sources A and B with a certificate each
- **WHEN** the `ca_ciphertext` of A is copied into the row of B, and then the `ca_ciphertext` of B is copied into its own `config_ciphertext`
- **THEN** a schema request for B is `500` `{"error":"internal_error"}` both times, the log names the id of B and `secret_decrypt_failed`, and no certificate or URL part is in the output

#### Scenario: Responses and logs carry no certificate

- **WHEN** the responses and the process output of the registration, the list, a test and a failed connection with `caCertificate` are searched for `CAcanary`
- **THEN** none contains it

#### Scenario: A source without one

- **WHEN** a source is registered without `caCertificate`, and a `csv` source is uploaded
- **THEN** `ca_ciphertext` is `NULL` for both

### Requirement: Webhook URL and secret are sealed like a source credential

A webhook destination's URL and secret SHALL be stored only as `v2.<kid>.<iv>.<data>` from the same AES-256-GCM sealing as a source's connection URL (`encryptSecret`), with the key from `SECRET_KEY` and the additional data `<destination id>:webhook-url` and `<destination id>:webhook-secret`, so a ciphertext moved to another row or column does not open. The previous secret of a rotation SHALL be sealed with `<destination id>:webhook-secret-prev` and discarded when its 24 hours end. The SMTP password SHALL come only from the environment (`SMTP_PASSWORD` or `_FILE`) and SHALL NOT be stored. No response, log line, audit entry, metric, error message or run record SHALL hold the URL, its path, the secret or the SMTP password. `docs/operations.md` ("Rotating secrets") SHALL say that a `SECRET_KEY` changed without `SECRET_KEY_PREVIOUS` makes every destination unreadable (deliveries fail with `secret_unreadable`), and point to the rotation procedure.

#### Scenario: A moved ciphertext

- **GIVEN** the `url_ciphertext` of destination A copied into the secret column of A
- **WHEN** a delivery is tried
- **THEN** it fails with `secret_unreadable`, and the log holds the destination id and no part of the value

#### Scenario: Another key

- **GIVEN** a destination created under one `SECRET_KEY` and the service restarted with another and no `SECRET_KEY_PREVIOUS`
- **WHEN** it is listed and a delivery is tried
- **THEN** the list still shows it, and the delivery fails with `secret_unreadable`

### Requirement: A stored value names its key

A sealed value SHALL be `v2.<kid>.<iv>.<data>`; `<kid>` SHALL be 8 base64url characters derived from the key by HKDF with its own context, never a hash of the key, never the key. The reader SHALL also open `v1.<iv>.<data>` values, trying the current key and then the previous one, and SHALL open a `v2` value with the key its `<kid>` names, failing at once when it names neither.

#### Scenario: Old and new values

- **GIVEN** a `v1.` value sealed under `K1`, and the service started with `SECRET_KEY=K1`
- **WHEN** the source is used, then the key is replaced (`SECRET_KEY=K2`, `SECRET_KEY_PREVIOUS=K1`) and the source is used again
- **THEN** both calls succeed, and a source registered under `K2` has a value starting `v2.`

#### Scenario: Unknown key id

- **GIVEN** a `v2` value whose `<kid>` is that of neither configured key
- **WHEN** a call needs it
- **THEN** it fails as "Encryption at rest" says, with `secret_decrypt_failed`

### Requirement: The previous key decrypts and never encrypts

`SECRET_KEY_PREVIOUS` SHALL be used only to open stored values. Every new value and every value written by `paneloom rekey` SHALL be sealed with `SECRET_KEY`. Session cookies, the CSRF value, the sign-in cookie and the static-token fingerprint SHALL be derived from `SECRET_KEY` only, so a rotation ends every existing session and everyone signs in once.

#### Scenario: Cookie after rotation

- **GIVEN** a person signed in under `K1`, and the service restarted with `SECRET_KEY=K2` and `SECRET_KEY_PREVIOUS=K1`
- **WHEN** the old cookie is sent to `GET /api/v1/session`
- **THEN** the answer is `401`, and a new sign-in works

#### Scenario: Webhook receivers unchanged

- **GIVEN** a destination with secret `S` before the rotation and after `paneloom rekey`
- **WHEN** a delivery is signed in each case
- **THEN** both signatures are made with `S`

### Requirement: Rotation is documented step by step

`docs/operations.md` ("Rotating secrets") SHALL give the order: set `SECRET_KEY_PREVIOUS` to the old key and `SECRET_KEY` to the new one, restart every replica, run `paneloom rekey --dry-run` and `paneloom rekey` until `changed 0` and `unreadable 0`, remove `SECRET_KEY_PREVIOUS`, restart. It SHALL say that everyone signs in again once, give the rekey command for Compose, Kubernetes and ECS, and say the key is kept with the backup it belongs to.

#### Scenario: Steps present

- **WHEN** `docs/operations.md` is read
- **THEN** it contains `SECRET_KEY_PREVIOUS`, `rekey --dry-run`, the three platform commands and the sign-in-again sentence, and no longer says there is no re-encryption tool
