## Why

`mysql2` 3.26 refuses `caching_sha2_password` full authentication on a connection without TLS unless `allowPublicKeyRetrieval` or `serverPublicKey` is set (`PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`). A MySQL 8.4 source with `sslmode=disable` cannot connect, and the MySQL integration tests cannot start.

## What Changes

- With `sslmode` `disable` (or none) and the host `localhost`, `127.0.0.1` or `::1`, the adapter passes `allowPublicKeyRetrieval: true`.
- With any other host and no TLS the driver's refusal is the reason `ssl_required`; the person-facing text says to use `no-verify` or `verify-full`.
- TLS modes are unchanged. The test runner and helpers set the option for their loopback admin connections.

## Impact

`packages/data` (mysql connection and errors), frontend message text, docs, tests.
