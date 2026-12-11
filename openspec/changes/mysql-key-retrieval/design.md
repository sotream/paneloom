## Decision

Allow public key retrieval only when there is no TLS and the host is loopback. Map `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` to the existing reason `ssl_required` ("this server needs TLS"); no new code, so API, UI tables and docs keep their lists.

## Why

Over loopback there is no network path on which the server's public key could be substituted. Elsewhere, TLS is the only safe way to protect the password. MySQL 8.4 generates a self-signed certificate, so `no-verify` works out of the box.

## Rejected

- Always allow retrieval: the password is exposed to a key substitution on the network path.
- Hold `mysql2` at 3.24: blocks future updates and newer MySQL support.
