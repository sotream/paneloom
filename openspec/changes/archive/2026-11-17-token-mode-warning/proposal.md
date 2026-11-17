## Why

Security audit M6 follow-up. Token mode has no roles: anyone with the token is an admin. When `PUBLIC_URL` names a non-loopback host, the service is meant for people to reach, so the operator should be told at startup.

## What changes

- `serve` logs one `warn` line at startup in `AUTH_MODE=token` when `PUBLIC_URL` is set to a host other than `localhost`, `127.0.0.1` or `[::1]`.
- `docs/security.md` and `docs/install.md` say token mode is for one person or a trusted team.

## Impact

Capability `auth-modes` (one ADDED requirement). No behaviour change besides the log line; no token or secret is logged.
