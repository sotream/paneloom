## Context

`connect-postgres-structured` (merged as #222, not implemented, not archived) specifies a field form for `POST /api/v1/sources`, a test route, failure reasons and a derived key. Its decision 2 gives `sslmode` the values `disable`, `require` and `verify-full`, maps `require` to the driver's `no-verify`, and defaults to `require` for a remote host. The security audit (`M7`, `M8`, `L2`, `L3`, `L9`) found that this does not protect the password from an attacker in the middle, that the test route's limit does not bound an admin with many tokens, and that the URL form (kept for scripts, and accepted by the test route) skips the field form's checks. The owner's decisions are quoted in `proposal.md`. This change amends the spec before anything is implemented.

## What the code and the driver say (read before deciding)

Installed: `pg` 8.23.1, `pg-connection-string` 2.14.1, Node 24.

1. **`pg-connection-string` reads files named in the URL.** In `parse`, `sslcert`, `sslkey` and `sslrootcert` are read with `fs.readFileSync` and put in `ssl.cert`, `ssl.key` and `ssl.ca`. The only thing that keeps a URL from reading a server file today is the allowlist `KEPT_PARAMS = ["sslmode", "host"]` in `packages/data/src/postgres/connection.ts`, which deletes every other parameter. Adding `sslrootcert` to that list would let an admin name any file on the server (`?sslrootcert=/etc/passwd`: the content then reaches TLS as a CA and a failure reveals little, but the file is read, and `sslcert` and `sslkey` are the same code path). The CA therefore has to come as text, not as a path (decision 3).
2. **`sslmode` in `pg-connection-string` 2.14.1.** `disable` is `ssl: false`; `no-verify` is `ssl: { rejectUnauthorized: false }`; `require`, `prefer` and `verify-ca` leave `ssl: {}` (Node's defaults: certificate chain and host name checked, that is `verify-full`) and print a deprecation warning that this changes in `pg` 9; `verify-full` is `ssl: {}`. With a CA, `ssl: {}` gets `ca`, and Node then trusts only that CA (`tls` replaces the default store when `ca` is given).
3. **An `ssl` option next to a `connectionString` is overridden.** `ConnectionParameters` (`pg/lib/connection-parameters.js`, the `Object.assign({}, config, parse(config.connectionString))` step) lets the parsed string win, and a URL with `sslmode` always parses to an `ssl` key. So the adapter cannot pass `connectionString` with `sslmode` and an `ssl: { ca }` beside it. It has to read the URL itself and give the driver the parts (decision 5).
4. **Environment fallbacks.** `val()` in the same file returns `config[key]` when it is truthy and otherwise `process.env.PG<KEY>`, so an empty `password` (falsy) falls back to `PGPASSWORD`; `user`, `host`, `port` and `database` fall back to `PGUSER`, `PGHOST`, `PGPORT`, `PGDATABASE` and, for `user`, to `$USER`; an undefined `ssl` reads `PGSSLMODE`; and a `password` of `null` makes `client.js` read `~/.pgpass` (deprecated, removed in `pg` 9). A `password` that is a function is called for every password request and its string result, even `""`, is used as it is, so it is the way to say "no password, and do not look elsewhere". This is audit L2.
5. **`pg` sends the password when the server asks.** For `authenticationCleartextPassword` it sends it as it is, for MD5 a hash that is also usable by an attacker. With `ssl: false` or `rejectUnauthorized: false` nothing proves who asked. This is audit M7 and L9.
6. **A server with no TLS** answers the driver's SSL request with `N`, and the driver fails with the text "The server does not support SSL connections". That is `ssl_unsupported` of the merged change; it stays.
7. **Certificate errors** reach the driver's callback as Node TLS errors with a `code`: `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `ERR_TLS_CERT_ALTNAME_INVALID` and others. The merged change put all of them in `ssl_failed`.
8. **The adapter's `connect` takes `{ url, schema? }` and nothing else** (living `postgres-adapter`, "Connect"); the conformance `connect.invalid` check uses bad configurations of that shape. A new optional key `ca` does not break either.
9. **Source rows.** `sources.config_ciphertext` holds the sealed URL (`v1.<iv>.<data>`, additional data = the row id). Recent migrations (`0009` currency, `0010` and `0011` audit kinds) each came with a fixture generation under `packages/backend/test/fixtures/upgrade/` and an `upgrade-00NN.integration.test.ts`, and a test fails when the newest fixture is older than the newest migration (living `upgrade-test`, "Every change of shape adds a generation"). `replace-csv-source` (an open change) plans `0012_audit_replace.sql`; whichever of the two is implemented second takes the next number, hence `00NN` in the specs. **The numbering rule** (for this change and for `replace-csv-source`, whose merged files are not edited): a migration takes the first number that is free in `packages/backend/migrations/` on `main` when its implementation PR is rebased for merge. The first change to land keeps its number (`0012` if it is `replace-csv-source`); the second renames its file to the next one (`0013`), makes its fixture again from `main` after the first landed (a fixture is made by the code *before* its migration, so it is regenerated, named `store-<number before it>-v2.sql`, not merely renamed), renames its upgrade test, adds its number to every test that lists the applied versions, and rewrites the names in `fixtures/upgrade/README.md`. A test (`upgrade-fixture.test.ts`) fails when the newest fixture is older than the newest migration, so a wrong order is caught in CI.

## What this change supersedes in `connect-postgres-structured`

Nothing of that change is edited. Each row names the requirement (or decision) that this change replaces with a `MODIFIED` requirement of the same header, so that after both are archived in order the text is right.

| This change | Supersedes in `connect-postgres-structured` | What changes there |
| --- | --- | --- |
| `sources-api` "Register a PostgreSQL source" | the `MODIFIED` requirement of the same name | `caCertificate` and the SSL mode resolution; the URL form is checked; the view has `hasCaCertificate`; the limit also names the global ceiling |
| `sources-api` "Connection details as separate fields" | `ADDED` requirement of the same name | `sslmode` values `verify-full`, `no-verify`, `disable` (no `require`, no mapping), the default moves to "The SSL mode of a connection"; a socket path in `host` is named; scenarios for `require`, "A remote host defaults to encryption", "A local host defaults to plaintext", "Other loopback spellings", "An explicit mode wins" and "SSL modes" move to the new requirement and are rewritten |
| `sources-api` "Connection failures have a reason" | `ADDED` requirement of the same name | the ninth reason `certificate_untrusted`; `ssl_failed` keeps the other TLS errors; the scenarios "Encryption" and "A server without encryption" |
| `sources-api` "Test a connection" | `ADDED` requirement of the same name | field form only (the scenario "The URL form" is replaced by "The URL form is not accepted"); `caCertificate`; the second limit |
| `postgres-adapter` "Connection failures carry a reason" | `ADDED` requirement of the same name | the same ninth reason and its codes |
| `source-screens` "Connect PostgreSQL" | `MODIFIED` requirement of the same name | SSL mode options, hints and values; the CA field; the focus and the `400` paths |
| `source-screens` "Test connection" | `ADDED` requirement of the same name | the body carries `sslmode` and `caCertificate` |
| `source-screens` "Messages for a failed connection" | `ADDED` requirement of the same name | `ssl_required` sentence (Verify full), the two `certificate_untrusted` sentences, focus on the CA field |
| `form-components` "The connection and token forms use the form components" | `MODIFIED` requirement of the same name | the CA text area in Advanced and its message |
| `rate-limits` "Request limits" | `MODIFIED` requirement of the same name | `RATE_LIMIT_SOURCE_TEST_GLOBAL`, the label `source_test_global` |
| `secrets` "Separate connection fields are not stored separately" | `ADDED` requirement of the same name | the certificate is not in a message either |
| `threat-model` "The probe is documented" | `ADDED` requirement of the same name | the two limits, the field-only route, what stays open; the sentence on the `require` default is removed (moved to "The TLS choices are documented") |
| (no delta) `roles` "Permission table" | `MODIFIED` requirement | unchanged: the row for `POST /sources/test` is already `admin` |

Also superseded, as decisions of the merged `design.md` (not as requirements): decision 2 (the `sslmode` row of the table and the paragraph "Default"), decision 4 (the rows `ssl_required` and `ssl_failed` of the table and the sentence that there are eight reasons: there are nine), decision 6 (the bullet "The URL form is accepted by the test route too" and the bullet "Limit"), decision 9 (the SSL mode select and its hint), the risk "A local-network database without TLS fails on the first try (the default is `require`)" (the default is `verify-full`; the failure is still `ssl_unsupported`), and the first item of its "To confirm" list. The merged `tasks.md` items 3.1, 3.6, 3.8 and 4.3 and the SSL parts of its "Tests" list are replaced by this change's `tasks.md`.

**The order of archiving**: `connect-postgres-structured` first, then `connect-postgres-tls-hardening`. The `MODIFIED` headers of this change exist in `openspec/specs/` only after the first archive. The two living requirements this change modifies directly ("Connect" of `postgres-adapter`) are not touched by the first change, so their text is the living one.

## Decisions

### 1. The vocabulary: `disable | no-verify | verify-full`, no `require`

The API says what the driver does. `verify-full` is certificate chain and host name checked; `no-verify` is encryption without checking (the UI says "Encrypt without verifying"); `disable` is none. The merged change kept the libpq word `require` and mapped it to `no-verify`, because `pg` 8 reads `require` as `verify-full`. That left the word meaning three things (libpq: no verification; `pg` 8: verification; `pg` 9: libpq again) and made the mapping test the only thing standing between a driver upgrade and a silent downgrade. Using the driver's words removes the mapping and the test.

`require` is **not** accepted as an alias, not even for `verify-full`. It never shipped (the structured form is not implemented), so no script uses it in the field form. In the URL form scripts may already write `?sslmode=require`, which today means `verify-full` and tomorrow, under `pg` 9, means "encrypt without verifying". A `400` that says "Use verify-full, no-verify or disable." costs a script one edit and cannot silently weaken. `prefer`, `verify-ca` and `allow` are refused for the same reason. Values are case sensitive (`VERIFY-FULL` is refused), as the driver's are.

### 2. The default

`resolveSslMode(host, sslmode, hasCa)` in the backend, one function for the field form, the URL form and the test route:

1. an explicit `sslmode` wins (`disable` to a remote host is accepted: the person chose it, and the UI says what it means);
2. otherwise a `caCertificate` means `verify-full`, whatever the host (a person who pastes a CA wants it used; the other reading, a silently ignored certificate for `localhost`, is worse);
3. otherwise the host is normalised (one pair of brackets removed, lower case, one trailing dot removed) and `localhost`, `127.0.0.1` and `::1` are `disable`;
4. anything else is `verify-full`.

The list of local names is the owner's and the merged spec's, unchanged (`127.0.0.2`, `::ffff:127.0.0.1`, `host.docker.internal` and Compose service names are not in it). The resolved value is **written into the stored URL**: for the field form by the builder, for the URL form by appending `sslmode=<mode>` to the query when it is absent (the rest of the string is left as it was written, because re-serialising with the `URL` setters changes percent-encoding of the user and password, finding 3 of the merged design). The stored URL then never depends on this rule.

### 3. The CA certificate

**Field.** `caCertificate`, a string, optional in both forms and on the test route, like `schema`. Not accepted as a path: the PEM travels as text, and the service reads no file because of it (finding 1).

**Validation** (`validateCaCertificate`, in `@paneloom/data` (`postgres/tls.ts`) because the adapter checks it too, and the backend imports it):

- a string of at most 524288 characters (512 KiB, counted as sent). The cap fits the AWS RDS global bundle (about 100 certificates, 150 to 300 KB), the main real case of pasting a CA, and a bundle of 256 certificates of 2 KB;
- after replacing `\r\n` with `\n`, it is one or more blocks `-----BEGIN CERTIFICATE-----`, base64 lines, `-----END CERTIFICATE-----`, separated and followed only by white space, and nothing before them;
- at most 256 blocks (the checks run in the order size, structure, count, parsing, so a hostile value is refused before it is parsed);
- each block is parsed by `new crypto.X509Certificate(block)` (Node, no dependency), which rejects bad base64 and bad DER;
- the stored and used value is the normal form: each certificate printed by the parser, joined with `\n`, one final `\n`.

A private key, a certificate request, `TRUSTED CERTIFICATE` or `openssl x509 -text` output (text around the block) is refused, so a person who pastes the wrong file cannot store a private key. The error sentences are fixed and say nothing of the content. The CA flag of the certificate is not required: the server's own self-signed certificate is a valid trust anchor and is the most common thing a person has. A certificate that is expired is accepted (the connection then fails with `certificate_untrusted`; checking it at registration would be a second place for the same check).

**With a mode that does not verify** (`disable`, `no-verify`) a certificate would be stored and never used, which would make the person believe the connection is verified. So it is `400` at `/caCertificate`, and the dialog does not show the field in those modes.

**How the driver gets it.** As `ssl.ca` on an explicit `ssl` option (decision 5), the equivalent of libpq's `sslrootcert` read from memory instead of from a file. The owner said "Keep `sslrootcert` (from the PEM)": that is what this is, and the URL parameter `sslrootcert` (a path) stays out, so `KEPT_PARAMS` shrinks to `["sslmode"]` and the file-reading parameters are refused at the API instead of silently dropped. To confirm with the owner: the lead's text said `KEPT_PARAMS` "must pass it"; passing the parameter would read a server file named by an admin (finding 1), so the CA is an adapter key, not a URL parameter.

**Storage: a new nullable column, not a combined blob.** Options:

- *A combined sealed blob* (`config_ciphertext` holds `{ url, ca }` as JSON). It changes the format of every existing row, needs a backfill and a version bump of `v1.`, and a bug there breaks every source. Rejected.
- *A column `ca_ciphertext text NULL`.* An additive migration (`ALTER TABLE sources ADD COLUMN`), no backfill, `NULL` means none (every existing source, every CSV source), nothing in `config_ciphertext` changes, and `hasCaCertificate` is `ca_ciphertext IS NOT NULL` without a decrypt. Chosen.

Sealed with the same `encryptSecret`, but with the additional data `<id>:ca`, not the bare id: the existing scheme binds a ciphertext to its row, and the new column must also be bound to its purpose, so a database-level attacker cannot copy `config_ciphertext` into `ca_ciphertext` (the URL text would then reach TLS as a certificate) or the reverse. A certificate is public, so this is defence in depth and the owner's "stored encrypted with the URL" in one rule. Migration `00NN_source_ca.sql`: `ALTER TABLE sources ADD COLUMN ca_ciphertext text;` plus a fixture generation made by the code before it and an upgrade test, as `0010` and `0011` did (living `upgrade-test`). It takes only a brief catalogue lock; it is additive, and the restore of the backup taken before the upgrade is the way back, as `docs/upgrade.md` says.

**What the API shows.** The source view of a `postgres` source gets `hasCaCertificate: boolean`, in every route that returns a source (so the exact key list of the registration scenarios changes). A `csv` source has no such key. The certificate itself never leaves the service. Not shown: the mode (a stored URL part, like the host); a warning chip for an unverified source is out of scope.

**What the person sees.** The "CA certificate" text area (a `TextArea` of the form components: native `textarea` inside `FormField`, monospace, 6 rows; not a `FileDrop`, which is the CSV control and would need a file read in the browser for a text the person copies anyway). Its hint says that empty means the usual public authorities, that a server with a private or self-signed certificate needs its CA certificate here, and that it is used for this source only. When the server's certificate is not trusted, the alert says what to do (decision 6). The person who has a self-signed server has two honest choices, and the UI says both: add the certificate, or "Encrypt without verifying" with the plain warning.

**Size, cost and the request body.** (Added by the lead's review: the caps are 256 certificates and 512 KiB so the AWS RDS global bundle fits.)

- *The request body.* The JSON routes use Fastify's default `bodyLimit` of 1 MiB (`Fastify({...})` in `app.ts` sets none; `docs/api.md` says "at most 1 MiB"). A `caCertificate` of 524288 characters is about 532 KB as JSON (each line end becomes `\n`, or `\r\n` as four characters, so +2% to +3%), plus a few hundred bytes of other fields: it fits. **Nothing has to be raised.** A body over 1 MiB is `413` `payload_too_large` before the value is read, which is right for a value that cannot be valid (the app's own client check stops at 524288 characters, so it never sends one). A test sends a value at the cap and a body of 1048577 bytes.
- *The column.* `ca_ciphertext` is `text`; the sealed value is the base64url of the ciphertext, so up to about 700 KB for a value at the cap. PostgreSQL stores it out of line (TOAST) and the limit is 1 GB, so the cap, not the column, is what bounds it. It is read only for the source being used, not by the list (`hasCaCertificate` is `IS NOT NULL`), so `GET /sources` does not move it.
- *Parsing.* Measured on this machine with Node 24: 256 small certificates parse with `X509Certificate` in about 4 ms (RSA-4096 certificates of 2 KB are a little more, still a few milliseconds). The value is parsed once at registration (and once per Test), and the adapter validates it again on each `connect` (one call per registered use of the source, not per query), which is the same few milliseconds. **Decision: no cache.** A cache of parsed certificates would add a place that holds certificate material, keyed by source, for a saving that the 10 s connect timeout and the network round trips dwarf. What a connection costs beyond that is OpenSSL loading the authorities for each TLS handshake (every pooled session, at most 4 plus the cancel connection); for 256 certificates that is a few milliseconds each. If it is measured to matter, the upgrade is one `tls.createSecureContext` per source kept in the connection's state, not a global cache; not done here.
- *Memory.* A value at the cap is held in a few copies in one request (the body, the parsed string, the normal form, the ciphertext), a few megabytes at most, and only for admins, under the connection rate limits.

**Trust is per source.** With `ca` given Node trusts only those certificates for that connection; nothing is added to the process or to other sources. An operator who wants one private CA for every source without pasting it can set `NODE_EXTRA_CA_CERTS` on the service (a Node feature that adds to the default authorities for connections that give no `ca`); the install docs may say so after a check in the integration test (tasks 6.2). It is not a feature of this change.

### 4. The URL form is checked (L2, L3, L9)

One function, `checkConnectionUrl(url)`, used by `POST /sources` after the form is chosen (the test route has no URL form). It refuses, with a fixed sentence at `/url` and before any connection:

- a scheme that is not `postgres:` or `postgresql:` (as today);
- a host that, percent-decoded, is empty, starts with `/` (a Unix socket: `postgres://u:p@%2Ftmp/db`), or does not pass the host rule of the field form (so `postgres://u:p@db.exämple.com/x` is refused, and the URL form no longer skips the checks, which audit M8 noted);
- an empty user or an empty password (L2): "The URL must include a user and a password.";
- any of the query parameters `host`, `hostaddr`, `sslrootcert`, `sslcert`, `sslkey`, `sslcrl`: `host` is how the driver is told a socket path (L3), `sslrootcert`, `sslcert` and `sslkey` are files that the driver's parser reads (finding 1), and `hostaddr` and `sslcrl` are libpq names that the driver ignores today and that are refused so a URL cannot say something the service does not do;
- an `sslmode` that is not one of the three (decision 1), or more than one `sslmode` parameter (a reader that took the last would flip the mode);
- any `#` (reviewer, required). `new URL` puts everything after `#` in the fragment, so appending `sslmode=verify-full` to `postgres://u:p@h/x#a` lands in the fragment, `searchParams.get('sslmode')` is `null`, and the adapter reads a legacy URL with no mode, which is plaintext: the default would silently downgrade. A literal `#` in a password must be `%23`. As a second guard, after the resolved mode is appended the service reads the URL back with the adapter's own parser and refuses the request unless the mode found equals the resolved one, so no other way of hiding the parameter works either;
- a percent escape that does not decode (`%zz`), in the user, password, host or database: `decodeURIComponent` throws on it, and a password function that threw or returned `undefined` would make the driver fall back to `.pgpass` or fail with a 500. It is `400` in the API and `invalid_config` in the adapter.

Other query parameters are ignored by the adapter, as they are today (`application_name`, `options`, `connect_timeout` and so on), and are not refused, so a URL copied from another tool still registers. The resolved `sslmode` is appended when absent (decision 2).

**The adapter checks too** (decision 5), for sources stored before this change: a stored URL with a socket host or no user no longer connects. This is a behaviour change on purpose and goes into the changelog. A stored URL with no password still connects (with an empty password, which is what trust authentication needs), but never with the service's own credential.

### 5. The adapter gives the driver explicit settings

`clientConfig(url, ca?)` parses the URL with `new URL`, keeps only `sslmode` from the query, and builds the driver configuration from the parts instead of passing `connectionString`:

- `host` (brackets removed, so an IPv6 address goes to the driver as `::1`, percent-decoded; a decoded value that starts with `/` rejects with `invalid_config`), `port` (the URL's, else 5432), `user` (percent-decoded; none rejects), `database` (the path, decoded as before with `decodeURI`; none means the user name, as libpq does), `password` as a **function** returning the percent-decoded password or `""` (finding 4);
- `ssl` from `sslmode`: `disable` `false`, `no-verify` `{ rejectUnauthorized: false }`, `verify-full` `{ rejectUnauthorized: true }` plus `ca` when given, the stored legacy values `require`, `prefer` and `verify-ca` as `verify-full` (what `pg` 8 does, now decided by the adapter, so `pg` 9 cannot change it), and no `sslmode` as `ssl: false` (what the stored URLs of today do, and `ssl` is always set so `PGSSLMODE` is never read);
- the startup `options`, `application_name`, the 10 second connect timeout and the type parsers as today;
- the `ssl` object holds **only** `rejectUnauthorized` and `ca`: the driver does `Object.assign(options, ssl)` into the TLS options (`connection.js`, `upgradeToSSL`), so a `servername`, `host`, `cert` or `key` in it would override what the driver sets, and the driver sets `host` for the certificate name check itself (and leaves `servername` unset for an IP address, where an IP SAN is what matches);
- there is **no `connectionString` key** (finding 3), a test guards it;
- `ca` is refused with `invalid_config` unless the mode is `verify-full` or one of its stored equivalents.

The same object (with the same `ssl`) goes to the pool and to the connection that cancels a statement (`cancelConfig`). Nothing is read from a file and no `PG*` variable or `.pgpass` is used (the test sets them all and checks what a fake server receives).

`checkConnectionUrl` and the adapter share the small parsing code, so the same URL is refused in the same way in both places; the backend's checks produce `400`s with sentences, the adapter's produce `invalid_config` without them.

### 6. Reasons: one more, `certificate_untrusted`

With `verify-full` as the default, the most common first failure of a person with a private or self-signed server is a certificate failure, with a fix of its own: give the CA, or knowingly choose not to verify. The merged `ssl_failed` sentence ("Check the SSL mode under Advanced and the server's certificate") says neither. Options: keep eight reasons and word `ssl_failed` for both cases, or split. Split, because the fixes differ and the app focuses a different field (the CA text area, not the SSL mode select).

| reason | When | Words the app shows |
| --- | --- | --- |
| `certificate_untrusted` | the certificate verification codes (self-signed, unknown or unreachable issuer, expired, not yet valid, revoked, name mismatch: list in `postgres-adapter`) | CA field empty or hidden: "The server's certificate could not be verified. If it uses a private or self-signed certificate, paste its CA certificate under Advanced. If you trust the network, choose SSL mode: Encrypt without verifying; that does not stop a man-in-the-middle." A CA was sent: "The server's certificate could not be verified with this CA certificate. Check that it is the one that signed the server's certificate, and that the host is the name in that certificate." |
| `ssl_failed` | any other TLS error (`ERR_SSL_*`, `ERR_OSSL_*`, the driver's "There was an error establishing an SSL connection") | "The encrypted connection could not be set up. Check the SSL mode under Advanced and the server's certificate." (unchanged) |
| `ssl_required` | unchanged signal | "The server requires an encrypted connection. Open Advanced and set SSL mode to Verify full." (was "Require") |
| `ssl_unsupported` | unchanged | unchanged: "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network." (the lead's sentence) |

Nine reasons now: `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `certificate_untrusted`, `ssl_failed`, `other`. The list is the same in `sources-api`, `postgres-adapter`, `source-screens`, the tasks and the tests; a test fails when the app's message table and the server's list differ. The two `certificate_untrusted` sentences are chosen by the app from whether it sent a certificate; the reason is the same. The app focuses the CA field and opens Advanced.

### 7. The test route and its limits (M8)

**Fields only.** `POST /api/v1/sources/test` answers `400` for `url`, at `/url`, "Send the separate fields here: host, database, user and password.", before a connection. The test route is a probe; the field form is the one with every host check, so the probe cannot be pointed at anything the registration would refuse. A script that wants to check a URL registers it (and deletes the source) or splits it. `POST /sources` keeps the URL form, now checked (decision 4).

**A ceiling on top.** `RATE_LIMIT_SOURCE_TEST_GLOBAL`: a sliding one-minute window over all actors, per replica, for `POST /sources/test` only. `POST /sources` is **not** under it (the lead's reviewer: a flood of probes must not stop an admin from registering a source); it keeps `RATE_LIMIT_SOURCE_TEST` per actor. Default **60**, range 0 to 100000, `0` off (the same shape as `RATE_LIMIT_SOURCE_TEST`). Why 60: the per-actor default is 20; a real use is one person pressing "Test connection" a few times, so 60 a minute over everybody is generous for any team and low enough that an admin with any number of tokens cannot probe faster than one connection a second per replica (3,600 an hour; each probe is bounded to 10 s to connect and 20 s overall). A higher default would make the ceiling a formality; a lower one would let two people testing at once refuse each other. The owner may tune it; nothing else depends on the number.

**Order.** The per-actor window is taken first; the ceiling only for a request that passed it. So one actor cannot use more than its own limit of the ceiling (a flooding token cannot starve the others beyond that), and a refusal by the actor window costs the ceiling nothing. `429`, `retry-after` and "before the body" as for the other limits. The metric label is `source_test_global` (`paneloom_rate_limited_total{limit}` gets a fifth value).

**What stays unbounded, and is written down.** (a) Both windows are per replica: N replicas allow N times the ceiling together (the same model as `RATE_LIMIT_MODEL`; a shared window through the store was rejected in the merged change and stays rejected). (b) An admin can still probe at 60 a minute per replica, with reasons that say whether a host answers, speaks PostgreSQL and accepts credentials; the reason codes are an oracle by design (the dialog needs them). (c) `POST /sources` is bounded per actor only, so an admin with many tokens can use it as a slower probe; a failed registration stores nothing. The threat model and `docs/operations.md` say all three. (c) The address policy is still none (loopback, private and link-local hosts are allowed; a Unix socket is not). (d) Minting tokens (audit L1) is a separate finding. `docs/threat-model.md` and `docs/operations.md` say all four.

### 8. The dialog

Advanced, in this order: Schema, SSL mode, CA certificate, Currency.

- SSL mode select: "Default", "Verify full", "Encrypt without verifying", "Disable". Safest first. Values: none, `verify-full`, `no-verify`, `disable`. The hint follows the selection (the hint line of `FormField` is one line; its text is replaced). The owner's requirement that the two weaker choices say plainly that they do not stop a man-in-the-middle is in their hints: "Encrypts, but does not check who the server is. Does not stop a man-in-the-middle." and "Sends the password and the data without encryption. Does not stop a man-in-the-middle." The "Default" hint says what the default is: "Verify full, and Disable for localhost. Verify full checks the server's certificate and name." The previous hint ("Default is Require, and Disable for localhost. Disable sends the password without encryption.") is superseded.
- CA certificate: shown for "Default" and "Verify full", hidden for the others (the text typed stays in the form state and is not sent), client check (starts with the PEM header, at most 524288 characters) on blur, the server's sentence on a `400` at `/caCertificate`.
- Focus after a failure: `certificate_untrusted` goes to the CA text area (Advanced opens and the field is shown, which it is in "Default" and "Verify full"; if the person had chosen "Encrypt without verifying" a certificate failure cannot happen).
- A failed Test or Connect empties Password and keeps the CA text (not a secret, the person pasted it with effort).
- `ssl_unsupported` after the new default: the quickstart database reached by its service name, and any database without TLS that is not on `localhost`, fails the first Test with "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network." Advanced opens with the SSL mode in focus. That is the guided path; `docs/install.md` says it too.

### 9. Sources that exist before this change

No migration rewrites a stored URL. A source with no `sslmode` in its URL connects without TLS as before; one with `sslmode=require` (or `prefer`, `verify-ca`) connects with verification, as `pg` 8 did and the adapter now decides itself. `docs/security.md` says: to move an old source to the new default, register it again with the fields (there is no edit). Two kinds of stored source stop connecting, because they are the vulnerabilities: a socket host, and a URL without a user. A stored URL without a password keeps working, with an empty password and never the service's. No source is ever given a CA certificate by a migration.

## Tests (the list that `tasks.md` refers to)

Unit (`packages/data`, `packages/backend`, `packages/frontend`):

- The default table (`resolveSslMode`): absent mode with `localhost`, `LOCALHOST`, `localhost.`, `127.0.0.1`, `::1`, `[::1]` gives `disable`; `db.example.com`, `10.0.0.5`, `127.0.0.2`, `::ffff:127.0.0.1`, `0:0:0:0:0:0:0:1`, `host.docker.internal`, `postgres` give `verify-full`; a CA gives `verify-full` for every host; every explicit value wins for every host; the three values pass and `require`, `prefer`, `verify-ca`, `allow`, `VERIFY-FULL`, `""` and a number are refused.
- The URL form: no password, empty password, no user, socket host (`%2F...`, `/tmp`, `?host=`), the file parameters, `hostaddr`, a host that fails the host rule, `sslmode=require`; accepted: a URL with extra parameters; the resolved mode is appended once and the rest of the string is unchanged (a password with `%40`, `%25`).
- The PEM validator: one certificate, a bundle, `\r\n`, trailing blank lines; refused: a private key, a certificate request, text around the block, `AAAA` body, 257 blocks, 524289 characters, a bundle of 100 and one of 256 certificates and exactly 524288 characters accepted, `""`, a path, a non-string; the output is the normal form; no sentence contains the input.
- `clientConfig`: the seven `sslmode` cases and `ssl`; the CA in `ssl.ca`; the same `ssl` in the cancel configuration; a function password that returns the decoded password and `""`; `PG*` set in the environment and ignored (a fake server records the startup message, the SSL request and the password); a socket host and a missing user reject with `invalid_config`; `sslrootcert=/etc/passwd` reads nothing (a `fs.readFileSync` spy).
- `clientConfig` shape: no `connectionString` key, `ssl` has only `rejectUnauthorized` and `ca`, IPv6 host without brackets, the password function never returns `undefined` (`%zz` in the user or password is `invalid_config`, and `400` in the API).
- The classifier: every certificate code is `certificate_untrusted`, `ERR_SSL_*` is `ssl_failed`, the other rows of the merged table are unchanged.
- The limits: the ceiling with a test clock (the scenarios of `rate-limits`), the configuration errors, the metric label.
- The source view has `hasCaCertificate`; `encryptSecret` with `<id>:ca` round-trips and does not open with the bare id.

Integration (`pnpm test:integration`, the harness of `api.integration.test.ts`):

- **A PostgreSQL container with a self-signed certificate** (`ssl=on`, a certificate and key made by `openssl` at the start of the run into a temporary directory, never committed; a server on a second port or a second container; the CI image is PostgreSQL 16): `verify-full` without a CA is `certificate_untrusted`; `verify-full` with the PEM as `caCertificate` succeeds, for Test and for Connect, and a query on the source runs through the pool; `no-verify` succeeds; `disable` to the TLS server succeeds when the server's `pg_hba.conf` allows `host` (and is `ssl_required` when it has only `hostssl` rules); a CA of another authority is `certificate_untrusted`; the right CA with an address the certificate does not name is `certificate_untrusted`. If the harness cannot start that container, the same cases run against an in-process TLS listener that speaks the PostgreSQL startup (answers the SSL request with `S`, upgrades with the generated certificate, then answers an authentication error), and the gap is written in the task.
- **A server without TLS** (the CI database) reached by an address that is not `localhost`: `ssl_unsupported` for `verify-full`, for `no-verify` and for an omitted `sslmode`; `disable` succeeds; the same server as `127.0.0.1` with `sslmode` omitted succeeds.
- The test route: `url` is `400` before any connection; the ceiling across three tokens; `POST /sources` is not refused by the ceiling.
- Registration: a source with `caCertificate` is `201`, `ca_ciphertext` starts with `v1.`, no text column holds the marker or `BEGIN CERTIFICATE`, `hasCaCertificate` is `true`; a ciphertext copied across rows or into `config_ciphertext` gives `500`.
- **IP hosts:** a TLS server reached by its IP address, once with a certificate whose subject alternative names have only a DNS name (`certificate_untrusted`) and once with an IP SAN (connects); the same for IPv6 when the test host has it.
- The upgrade fixture of the store before the migration: the column is added, old sources read and connect.
- The audit's reproductions (L2 with `PGPASSWORD` set, L3 with a `?host=` URL and a stored socket URL, L9 with a fake server that records what it receives): a fake server in the test that records whether an SSL request came and the password it was sent, with no exploit script copied.

Frontend (`test/sources.test.tsx`): the options and hints of SSL mode; the CA field shown and hidden by mode, not sent when hidden; the body of Connect and of Test; the client check of the CA field; a `400` at `/caCertificate`; the sentence and focus of each reason (a table-driven test over all nine); `certificate_untrusted` with and without a sent CA; no certificate and no password in `document.body.innerHTML` outside the inputs.

## Risks

- **First-connection failures for servers with private certificates.** Every person whose server uses a private or self-signed certificate now fails the first Test (`certificate_untrusted`) where the merged default would have passed (`require` did not check). The message says both ways out. Hosted services with public CAs that Node already trusts (most managed providers' wildcard certificates) work with no input; those with their own authority (AWS RDS) need the provider's CA bundle pasted (the global bundle fits the caps). Accepted: this is the point of M7.
- **The Compose quickstart database fails the first try** (`ssl_unsupported`, by its service name; the official image has no TLS), as it did under the merged default. The sentence and the focus lead to "Disable". `docs/install.md` says so before the person meets it.
- **Strictness for scripts.** A URL with no password, a `host` parameter, `sslmode=require` or a socket is now `400`, and a script that registered sources that way breaks (the sources already stored are not touched, except the socket and no-user ones). Intended: each of them was the finding. The changelog says it.
- **`pg` 9.** `sslmode=require` changes meaning there; the adapter decides the stored legacy values itself (decision 5) and the API refuses the word, so no behaviour hangs on the driver's reading. The `no-verify` and `verify-full` objects are plain TLS options. A test pins the seven cases.
- **A CA replaces the public authorities for its source.** A person who pastes only a private CA for a server that is later moved behind a public certificate gets `certificate_untrusted`; they register the source again. No edit exists yet (out of scope).
- **The ceiling can refuse legitimate people** when many admins test at once on one replica (60 a minute). `429` says wait a moment. The value is a variable.
- **The ceiling is per replica.** N replicas allow N times as much. Written in the docs and in the threat model; not fixed.
- **Migration number clash** with `replace-csv-source`; whichever lands second renumbers its file and its fixture. The specs say `00NN`.
- **The certificate is stored although public.** It costs a column and a seal; the alternative (plain) would add a second storage rule for a connection detail. Accepted per the owner's "stored encrypted with the URL".

## To confirm with the owner

1. **The vocabulary**: `disable`, `no-verify`, `verify-full`; `require` is refused, not an alias (decision 1). The alternative is `require` as an alias of `verify-full` (what `pg` 8 does), which would give scripts a smaller break and a worse `pg` 9.
2. **The default with a CA**: a `caCertificate` with no `sslmode` means `verify-full` even for `localhost` (decision 2).
3. **The CA is an adapter key (`ca`), not a URL parameter**: `sslrootcert` and the other file parameters are refused in a URL, and `KEPT_PARAMS` keeps only `sslmode`, not `sslrootcert` as the lead's note said (decision 3).
4. **The CA storage**: a new nullable column `ca_ciphertext`, sealed with the additional data `<id>:ca`, and a migration with a fixture (decision 3); the alternative is a combined blob (rejected).
5. ~~The caps~~ decided by the lead's review of 2026-11-17: one to 256 certificates and 512 KB, so the AWS RDS global bundle fits (decision 3, "Size, cost and the request body"). The numbers are the ones in the specs.
6. **The global ceiling**: `RATE_LIMIT_SOURCE_TEST_GLOBAL`, default 60 a minute per replica, `0` off, counting only `POST /sources/test` (decision 7, decided by the review).
7. **`certificate_untrusted` as the ninth reason**, with its two sentences (decision 6).
8. **The test route takes no URL** and the URL form of `POST /sources` is refused when it has a `host` parameter, a socket, no password or user, or an `sslmode` outside the three (decision 4).
9. **Stored sources are not rewritten** (decision 9): an old URL without `sslmode` stays plaintext until the source is registered again; the socket and no-user ones stop connecting.
10. **Hint texts** of the SSL mode options and of the CA field, and the text area (not a file drop) for the PEM.
