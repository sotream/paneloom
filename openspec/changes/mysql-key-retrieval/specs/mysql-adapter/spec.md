## ADDED Requirements

### Requirement: Key retrieval without TLS only on loopback

The adapter SHALL give the driver `allowPublicKeyRetrieval: true` only when no TLS is used (`sslmode` `disable` or absent) and the host is exactly `localhost`, `127.0.0.1` or `::1`. For every other host without TLS, and for every TLS mode, the option SHALL be absent. The driver's `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` SHALL map to the reason `ssl_required`, and no message SHALL hold the password.

#### Scenario: Loopback without TLS connects

- **WHEN** the options handed to the driver for `mysql://u:pw-canary@127.0.0.1/db?sslmode=disable` are listed
- **THEN** they hold `allowPublicKeyRetrieval` `true`

#### Scenario: A remote host without TLS gets a clear error

- **WHEN** the options for `mysql://u:pw-canary@db.example.com/db?sslmode=disable` are listed, and the driver fails with `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`
- **THEN** there is no `allowPublicKeyRetrieval`, and `connect` rejects with `connection_failed` and the reason `ssl_required`, with no password in the error

#### Scenario: TLS is unchanged

- **WHEN** the options for `sslmode` `no-verify` or `verify-full` are listed, on any host
- **THEN** there is no `allowPublicKeyRetrieval`
