## Why

The security audit of 2026-11-17 reviewed the merged spec `connect-postgres-structured` (#222, not yet implemented) and the code it builds on, and found that the way the service connects to a PostgreSQL source does not protect the source password from an attacker between the service and the database (M7), that the limit of the new test route can be walked around by an admin with tokens (M8), and three smaller holes that the URL form leaves open (L2, L3, L9). None is exploitable yet, because the structured form is not built. The owner decided to fix them in the spec first and to implement `connect-postgres-structured` only after this amendment is merged. This change is spec only. It amends that change; it does not edit it.

### The owner's decision (the source, verbatim)

The owner's decision of 2026-11-17, relayed by the lead:

> for remote hosts the default sslmode is `verify-full`. Advanced gets an optional CA certificate field (PEM, stored encrypted with the URL), plus explicit 'Encrypt without verifying' (pg no-verify) and 'Disable' choices whose hint says plainly that they don't stop a man-in-the-middle. localhost, 127.0.0.1 and ::1 keep `disable`. Keep `sslrootcert` (from the PEM). The URL form gets the same default when sslmode is absent (L9). Refuse a URL with no password (L2) and refuse Unix-socket hosts (L3). /sources/test takes structured fields only, with a global ceiling on top of per-actor (M8). Implement connect-postgres-structured only after this amendment is merged.

### The reviewer's changes (paneloom-reviewer, 2026-11-17, handled in this change)

Two required: (1) a `#` fragment makes an appended `sslmode` land outside the query, so the adapter reads no mode and connects in plaintext: any `#` in a URL is refused and the completed URL is read back with the adapter's parser and must carry the resolved mode before it is stored; (2) more than one `sslmode` parameter is refused. Recommended, all taken: integration cases for IP hosts (a DNS-only SAN is `certificate_untrusted`, an IP SAN connects, IPv6 given to the driver without brackets) and a configuration test that `ssl` has only `rejectUnauthorized` and `ca`; a test that the configuration has no `connectionString`; a password function that never returns `undefined`, so a bad percent escape is `400` in the API and `invalid_config` in the adapter, never `500`; the CA caps 256 certificates and 512 KB everywhere (the lead's earlier review, so the AWS RDS global bundle fits); and the global ceiling counts only `POST /sources/test`, with the residuals documented. The scenarios are in `sources-api`, `postgres-adapter`, `rate-limits` and `threat-model`.

### The findings (from the audit, in short)

- **M7.** `sslmode=require` is mapped to the driver's `no-verify`, which encrypts but does not check the certificate. `pg` 8 answers a password request in clear text or MD5, so an attacker who can sit between the service and the database or spoof DNS reads the password; the spec's "no plaintext by default" holds only against passive sniffing. Contributing factor: `KEPT_PARAMS` in `packages/data/src/postgres/connection.ts` keeps only `sslmode` and `host`, so `sslrootcert` is dropped and `verify-full` cannot work with a private CA, which pushes people to `require`. Fix chosen: default `verify-full` for remote hosts, a CA certificate, and hints that say what the other two modes do not stop.
- **M8.** `RATE_LIMIT_SOURCE_TEST` is a window per actor and per replica; each API token is its own actor and an admin can mint any number of them, so the limit does not bound probing of the network. The test route also accepts the URL form, which skips the host checks of the field form. Fix chosen: the field form only on the test route, and a ceiling over all actors on top of the per-actor window.
- **L2.** A URL with no password (or no user) makes `pg` use the service's own `PGPASSWORD`, `~/.pgpass`, `PGUSER` or `$USER`, so the operator's credential goes to a host the admin picks.
- **L3.** A URL can name a Unix socket (`?host=/var/run/postgresql`, `postgres://u:p@%2Ftmp/db`). On a bare-metal install with a local PostgreSQL that trusts the socket, an admin can reach the internal store. The field form refuses a leading `/`, the URL form does not.
- **L9.** A URL with no `sslmode` connects without TLS and sends the password in clear.

### What this change amends (the order of archiving)

`connect-postgres-structured` has been merged but not archived, so its requirements are not in `openspec/specs/` yet. The deltas here are written against the same capability names and against the requirement headers that change adds, and `design.md` says which requirement each delta supersedes. **Archive `connect-postgres-structured` first, then this change**: every `MODIFIED` requirement here names a header that exists only after the first archive. The merged change's files are not edited.

## What Changes

- **SSL mode vocabulary and default** (`sources-api`, `source-screens`): the API accepts `verify-full`, `no-verify` and `disable` (the driver's own words, so nothing is mapped) in the field form and in the URL's `sslmode`. `require` (and `prefer`, `verify-ca`, `allow`) is refused with `400`; `require` is not an alias, because it never shipped and its meaning differs between libpq and the driver. When `sslmode` is absent it is `verify-full`, except `disable` for the host `localhost`, `127.0.0.1` or `::1` (the same normalisation as before), and `verify-full` whenever a CA certificate is sent. The resolved value is written into the stored URL. Same rule for the URL form.
- **CA certificate** (`sources-api`, `secrets`, `postgres-adapter`, `source-screens`, `form-components`): an optional `caCertificate` (PEM, one to 256 certificates, at most 512 KB, nothing else, so that the AWS RDS global bundle fits) in both forms and on the test route; stored encrypted in a new nullable column `sources.ca_ciphertext` (a migration and an upgrade fixture); never returned (the source view has `hasCaCertificate`); never logged; given to the driver as `ssl.ca`, the only authorities trusted for that source. In the dialog: a "CA certificate" text area in Advanced, shown while SSL mode is "Default" or "Verify full".
- **Dialog** (`source-screens`): SSL mode options "Default", "Verify full", "Encrypt without verifying" and "Disable", each with a hint that says plainly what it does not stop; a new reason `certificate_untrusted` with its own sentence that says to add the CA certificate or to choose "Encrypt without verifying".
- **Reasons** (`sources-api`, `postgres-adapter`): a ninth reason, `certificate_untrusted`, for certificate verification failures; `ssl_failed` keeps the other TLS errors.
- **The URL form is checked** (`sources-api`, `postgres-adapter`): no user or no password is `400` (L2); a socket host, a `host` or `hostaddr` parameter and the file parameters `sslrootcert`, `sslcert`, `sslkey`, `sslcrl` are `400` (L3); the URL's host passes the host rule of the field form; the adapter never reads a `PG*` variable or a `.pgpass` file for a source and gives the driver its TLS settings itself, so a stored URL cannot make it read a file.
- **Test route** (`sources-api`, `rate-limits`): `POST /api/v1/sources/test` takes the field form only (`url` is `400`, "Send the separate fields here..."); `RATE_LIMIT_SOURCE_TEST_GLOBAL` (default 60 a minute, `0` off, per replica) is a window over all actors, taken after the per-actor one, for `POST /sources/test` only (`POST /sources` keeps its per-actor limit, so a flood of probes cannot block registration); the metric label `source_test_global`.
- **Docs** (`threat-model`, `docs/*` in the implementation): what each mode protects against, the per-source CA, the old sources that keep their stored mode, the Compose database that now needs "Disable" on the first try, the per-replica note.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sources-api`: "Register a PostgreSQL source", "Connection details as separate fields", "Connection failures have a reason" and "Test a connection" (the four come from `connect-postgres-structured`, modified); "The SSL mode of a connection", "A CA certificate for the server", "A source stores its CA certificate" and "The URL form is checked" (added).
- `postgres-adapter`: "Connect" (living, modified: the `ca` key); "Connection failures carry a reason" (from `connect-postgres-structured`, modified); "The TLS settings are explicit" (added).
- `source-screens`: "Connect PostgreSQL", "Test connection" and "Messages for a failed connection" (from `connect-postgres-structured`, modified).
- `form-components`: "The connection and token forms use the form components" (from `connect-postgres-structured`, modified).
- `rate-limits`: "Request limits" (from `connect-postgres-structured`, modified).
- `secrets`: "Separate connection fields are not stored separately" (from `connect-postgres-structured`, modified); "The CA certificate is encrypted too" (added).
- `threat-model`: "The probe is documented" (from `connect-postgres-structured`, modified); "The TLS choices are documented" (added).
- `roles`: none (the row of `POST /sources/test` is already `admin` in `connect-postgres-structured`).

## Impact

- `packages/data` (`postgres/connection.ts`: `clientConfig`, the pool and the cancel connection, `mapPgError`; a small `postgres/tls.ts` for the CA validation and the mode mapping; `postgres/adapter.ts`: the `ca` key), `packages/backend` (`api/sources.ts`, `api/access.ts`, `crypto.ts` unchanged, `api/openapi.ts`, `config.ts`, `limits/index.ts`, `metrics.ts`, a migration `00NN_source_ca.sql` with its fixture generation and upgrade test), `packages/frontend` (`screens/Sources.tsx`, `messages.ts`, `api.ts`, tests), `docs/api.md`, `docs/security.md`, `docs/threat-model.md`, `docs/install.md`, `docs/configuration.md`, `docs/operations.md`, `docs/data-sources.md`, `docs/ui.md`, `CHANGELOG.md`.
- One migration (a nullable column; no backfill) and one dependency-free validator (`crypto.X509Certificate` is in Node). No new egress.
- **Behaviour changes** for scripts and stored sources, listed for the changelog: a URL with no password or user, a socket host, a `host` parameter or an `sslmode` that is not one of the three is refused when a source is registered; a URL without `sslmode` is registered with `verify-full` (or `disable` for the three local names) instead of plaintext; the test route no longer takes a URL. Sources stored before this change connect as they did, with two exceptions that are the point of the change: a socket host and a URL with no user no longer connect, and the service's own `PG*` variables are no longer used.

## Out of scope

- Editing a source's connection or replacing its CA certificate (a source is registered again; "edit a connection" was out of scope of `connect-postgres-structured` too).
- Client certificates (`sslcert`, `sslkey`): the service does not authenticate with a certificate.
- A block list or an allow list for hosts (`SOURCE_HOST_ALLOW`): the address policy is still none; the rate limits and the field-only test route bound the probe, they do not remove it.
- A shared (database) window for the ceiling: it stays per replica, as `RATE_LIMIT_MODEL` is.
- Refusing clear-text and MD5 authentication unless the connection verifies the server (the audit's second option for M7, needs a `pg` client subclass).
- A warning in the source list for an old source that has no TLS.
- L1 (tokens minting tokens), L4 to L8 and L10 of the audit; they are other changes.
