## Context

`POST /api/v1/sources` takes `{ key, name, type, url, schema?, currency? }`, checks that `url` is a `postgres://` URL, encrypts it (AES-256-GCM, the row id as associated data), connects once to prove it, and inserts. A failure is `422 source_unreachable` with a fixed message. The adapter (`@paneloom/data`) turns every driver failure into `DataError` `connection_failed` or, for a missing schema, `invalid_config`, and drops the driver's text. There is no route that tries a connection without storing it. The frame the designer drew has separate fields, a test button and no Key.

## What the code says (read before deciding)

1. **There is no address policy for sources.** `packages/backend/src/limits/address.ts` only parses `TRUST_PROXY` and finds the client address. Nothing checks the host of a source URL: `docs/threat-model.md` says so under "Not covered" ("A source URL is not restricted ... a person with the token can use it to probe the network"). The structured `host` therefore gets the same treatment as the URL's host: a syntax check, no block list. A block list would break the main uses (a database on `localhost`, on a Docker network, on a private subnet, `host.docker.internal`).
2. **`pg` 8.23 reads `sslmode` in an unusual way.** `pg-connection-string` 2.14 treats `require`, `verify-ca` and `prefer` as aliases of `verify-full` (certificate and host name are checked) and warns that this changes in `pg` 9. `no-verify` means TLS without checking the certificate, which is what libpq calls `require`. `disable` means no TLS. The adapter keeps only the `sslmode` and `host` parameters of a URL.
3. **The URL is decoded by `pg-connection-string`**: user and password with `decodeURIComponent`, the database with `decodeURI`. `decodeURI` leaves `%2F`, `%3F`, `%23`, `%3B`, `%3A`, `%40`, `%26`, `%3D`, `%2B`, `%24` and `%2C` encoded, so a database name that contains one of `/ ? # ; : @ & = + $ ,` cannot be written in a URL path and read back. The `URL` setters also leave a literal `%` in a user name or password alone, so the builder must encode with `encodeURIComponent` itself and compose the string, not use `url.username = ...`.
4. **The driver's error text carries the host and port** (`connect ECONNREFUSED 127.0.0.1:1`, `getaddrinfo ENOTFOUND db.example.com`) and, for authentication, the user name (`password authentication failed for user "x"`). `mapPgError` already drops it; classification must read `code` (and, for two SSL cases, the text) and forward only the reason. Verified with `pg` 8.23: a closed port is code `ECONNREFUSED`, an unknown name `ENOTFOUND`, both with no SQLSTATE; they reach `mapPgError` as `connection_failed` without a state.
5. **The key is read in three places**: `source.key` is the `source` of the schema block that goes to the model (`packages/backend/src/api/generate.ts`, `chat.ts`), the namespace of `toSourceSchema(source.key, ...)` that validates a document (`api/access.ts`), and `query.source` inside every stored dashboard. See "The key and the model" below.
6. **`PATCH /api/v1/sources/:id` accepts only `currency`** (`bodyObject(req.body, ["currency"], ["currency"])`), so a `key` or `name` in the body is already `400 Unknown key`. There is no rename route.
7. **The frontend already has the key list**: `Sources` loads `GET /api/v1/sources` (every source with its `key`) before it opens a dialog.

## Decisions

### 1. Two forms, exactly one

The connection part of the body is one of:

- the URL form: `url` (and `schema?`), unchanged;
- the field form: `host`, `database`, `user`, `password` (required), `port?`, `sslmode?` (and `schema?`).

`schema` belongs to both because the URL form has always taken it beside the URL. A request is in the field form when any of `host`, `port`, `database`, `user`, `password`, `sslmode` is present, and in the URL form when `url` is present. Both is `400` with the message "Send either url or the separate fields, not both." on `/url` and on every field that was sent. Neither is `400` "Send url, or host, database, user and password." on `/url`. A partial field form (only `host`) is a field form: each missing required field is `Required.` on its own path. `bodyObject` keeps rejecting unknown keys. The common part (`name`, `type`, `key?`, `currency?`) is unchanged.

### 2. Field rules

| Field | Rule |
| --- | --- |
| `host` | a string of 1 to 253 characters that is a DNS name (labels of 1 to 63 of `[A-Za-z0-9_-]`, not starting or ending with `-`, separated by dots, one trailing dot allowed), an IPv4 address (`net.isIPv4`) or an IPv6 address (`net.isIPv6`, with or without brackets, no zone id). Whitespace, `://`, `@`, `/`, `?`, `#`, a `:port` and non-ASCII characters are refused. A name whose last label is all digits and that is not a dotted IPv4 (`127.1`, `0x7f.1`) is refused, because the URL parser would read it as an IPv4 address. A leading `/` (a Unix socket) is refused. Underscores are allowed because Docker service and container names can have them. |
| `port` | a JSON integer from 1 to 65535. Default 5432. A string is refused. |
| `database` | 1 to 63 characters, no control character, none of `/ ? # ; : @ & = + $ ,` (finding 3), not `.` or `..`. The same database cannot be named by a URL either; for such a name nothing works. |
| `user` | 1 to 63 characters, no control character. Any other character is allowed (percent-encoded on assembly). |
| `password` | 1 to 1024 characters, any character except NUL (the protocol cannot carry it). Not trimmed. Required and non-empty; a role with no password uses the URL form. |
| `schema` | as today: 1 to 63 characters, no NUL; default `public`. |
| `sslmode` | `disable`, `require` or `verify-full`; any other value is `400`. When it is omitted the default below applies. |

Messages are fixed sentences that never contain the value (a password in a `400` is the worst case). Issue paths are `/host`, `/port`, `/database`, `/user`, `/password`, `/schema`, `/sslmode`.

`sslmode` means what libpq documents, so the three values mean the same here as in `psql`: `disable` sends no TLS; `require` encrypts and does not check the certificate; `verify-full` encrypts and checks the certificate chain and the host name. The URL written into the store says so in the way `pg` 8.23 reads it: `disable` is `sslmode=disable`, `require` is `sslmode=no-verify` (not `require`, which `pg` 8 reads as `verify-full`), `verify-full` is `sslmode=verify-full`. A test pins this mapping so the `pg` 9 change (finding 2) fails a test instead of changing what `require` does.

**Default (decided by the lead's review of 2026-11-17).** The password must not cross the network in plaintext by default. When `sslmode` is omitted in the field form (of `POST /api/v1/sources` and of `POST /api/v1/sources/test`) it is `require` for every host except the three names of this machine, `localhost`, `127.0.0.1` and `::1`, for which it is `disable`. The rule is one function, `resolveSslMode(host, sslmode)`, used before the URL is assembled:

1. An explicit `sslmode` always wins, whatever the host (`disable` to a remote host is accepted: the person chose it).
2. Otherwise the host is normalised: one pair of brackets removed (`[::1]` is `::1`), lower-cased (`LOCALHOST` is `localhost`), one trailing dot removed (`localhost.` is `localhost`).
3. If the normalised host is exactly `localhost`, `127.0.0.1` or `::1` the mode is `disable`; any other host is `require`.

Other spellings of a loopback address (`127.0.0.2`, `::ffff:127.0.0.1`, `0:0:0:0:0:0:0:1`) and names that point at this machine (`host.docker.internal`, a Compose service name such as `postgres`) are not in the list and get `require`; the person who runs such a database without TLS chooses `Disable` under Advanced. The resolved value is what is written into the assembled URL (`sslmode=no-verify` or `sslmode=disable`), so the stored URL never depends on this rule afterwards. The URL form keeps its present behaviour (a URL without `sslmode` connects without TLS), so scripts do not change.

The cost is on the person whose database has no TLS and is not on this machine (the Compose quickstart database reached by its service name, a database in a private network): the first Test or Connect fails with `ssl_unsupported`, whose sentence says what to do ("Choose SSL mode: Disable under Advanced if you trust the network"). That is the intended trade: a plaintext password is a choice, not a default. `prefer` stays unavailable because `pg` 8 reads it as `verify-full` (finding 2). `docs/install.md` and the Compose notes say it.

### 3. The URL is assembled on the server

```
postgresql://$USER:$PASSWORD@$HOST:$PORT/$DATABASE?sslmode=$MODE
```

`$USER`, `$PASSWORD` and `$DATABASE` are the values after `encodeURIComponent`, `$HOST` is the host as given with an IPv6 address in brackets, `$PORT` is the number and `$MODE` the mapped `sslmode`. The string is composed, not built with the `URL` setters (finding 3). The result goes through the same path as a URL from a script: `validUrl`, `encryptSecret`, `introspect`, `INSERT`. Nothing about the stored value, the source view or the log changes, so there is no migration and no change to `secrets`. The assembled URL is a local variable of the request: it is never logged, never put in an error and never returned. The test corpus (below) proves that the URL read back by `clientConfig` gives the same host, port, user, password and database as were sent, for passwords and users with `@ : / ? # % + & = space ' " \ ü` and a leading or trailing space, and for IPv6 hosts.

The alternative, passing the fields to the adapter and never building a URL, was rejected: the adapter's `PostgresConfig` is `{ url, schema }` and the conformance suite checks that shape, and the owner asked for a URL built on the server.

### 4. Reasons

The adapter classifies; the backend whitelists. `DataError` has an optional `details`, so no new field is needed: `details.reason` is one of the eight strings below. `mapPgError` sets it for connection failures, and `connect` sets `schema_missing` on its existing `invalid_config` for a missing schema or no `USAGE`. `toJSON` still does not include `details`.

| reason | When (driver signal) | Words the app shows |
| --- | --- | --- |
| `host_unreachable` | `ENOTFOUND`, `EAI_AGAIN` (DNS), `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `ETIMEDOUT`, `ECONNRESET`, the driver's connect timeout (10 s) | "The server could not be reached. Check the host and the port, and that the database accepts connections from where Paneloom runs." and, when the host is `localhost`, `127.0.0.1` or `::1`: " From inside Docker, localhost is the container, not your computer." |
| `auth_failed` | SQLSTATE `28P01`; `28000` that is not an SSL refusal; `42501` while connecting (no `CONNECT` right) | "The user or password was refused. Check them and try again." |
| `database_missing` | SQLSTATE `3D000` | "The server has no database with this name, or the user may not open it. Check the database name." |
| `schema_missing` | the adapter's schema check: no such schema, or no `USAGE` | "The schema was not found, or the user cannot read it. Check the schema under Advanced and the user's rights." |
| `ssl_required` | SQLSTATE `28000` or `28P01` whose text says the server wants encryption (`no encryption`, `SSL off`, `SSL/TLS required`) and the connection used `disable` | "The server requires an encrypted connection. Open Advanced and set SSL mode to Require." |
| `ssl_unsupported` | the driver's "The server does not support SSL connections" (the connection asked for TLS, `require` or `verify-full`, and the server has none) | "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network." |
| `ssl_failed` | a TLS error (`DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`, `ERR_TLS_CERT_ALTNAME_INVALID`, any `ERR_SSL_*`) | "The encrypted connection could not be set up. Check the SSL mode under Advanced and the server's certificate." |
| `other` | everything else (`53300` too many connections, `57P03` starting up, any other `08*` or `28*`, an unknown error) | "The database did not accept the connection. Check the details and try again." |

The SSL checks run first, then the code classes. The text of the driver is read only to tell the SSL refusal from a wrong password (both are `28000`); it is never forwarded.

The lead's list had `source_unreachable` for "other". That is the `error` code of the answer, so `reason` for the rest is `other` here, to avoid `{ error: "source_unreachable", reason: "source_unreachable" }`. `ssl_unsupported` and `ssl_failed` are added to the `ssl_required` the owner named. With the default now `require`, "the server has no SSL" is the common first failure of a local-network database, and it needs its own sentence (the inverse of `ssl_required`: the person must choose Disable, not Require). A certificate or handshake failure is a third case with a third fix, so `ssl_failed` stays. Eight reasons in all, the same list in `sources-api`, `postgres-adapter`, `source-screens`, the tasks and the tests.

### 5. The answers

- Connect: `422 { error: "source_unreachable", message, reason }`. `error` and `message` are unchanged (additive), so existing scripts keep working.
- Test: `200 { ok: true, tables: <n>, truncated?: true }` where `tables` is the number of tables, views and materialized views the role can read in the schema (`introspect` with no samples, no values), and `truncated` appears when the introspection was cut. On failure the same `422` as Connect. A failure is a `422` and not `200 { ok: false }` so that a script can use the status, and the app handles Test and Connect in one place.
- `GET /sources/:id/schema` keeps its `502` and gains no reason.

### 6. The test route

`POST /api/v1/sources/test`, minimum role `admin` (one row of the permission table; the guard runs before the body is read). Body: the connection part only, optionally `type: "postgres"`; `name`, `key` and `currency` are unknown keys. It builds the URL (field form) or takes it (URL form), `connect`s, `introspect`s with defaults, closes in `finally`, and answers. It does not call `encryptSecret`, `INSERT` or `insertAudit`.

- **Bound.** The adapter's connect timeout (10 s) and the introspection's own statement timeouts bound the work; the route adds a 20 s deadline for the whole probe (connection closed, `422` reason `other`) so a hostile server that accepts and then says nothing cannot hold the request.
- **Limit.** A per-actor sliding one-minute window, `RATE_LIMIT_SOURCE_TEST`, default 20, `0` off, 0 to 100000, per replica, built like `RATE_LIMIT_MODEL` (`SlidingWindow`, taken in the `onRequest` hook after `requests` and before the body). It counts `POST /api/v1/sources/test` and `POST /api/v1/sources`: Connect now returns the same reasons, so it is the same oracle. `429 rate_limited` with `retry-after`, metric `paneloom_rate_limited_total{limit="source_test"}` (the label set gets one value). A shared (database) budget was rejected: the existing `Budgets` are optional and cost a store round trip, and a per-replica window is the model the owner already accepted for `RATE_LIMIT_MODEL`.
- **No audit row.** The audit log is about runs of the model and of queries on a source (`sourceId` is not nullable in the entry type); a probe has no source. Connect is not audited today either. A structured log line `source test` at `info` carries the actor id, `ok`, `reason` and the duration, never the host, port, user, database or password. The rate limiter's `warn` line already names the limit and the actor. To confirm: an audit kind `source_test` would need a migration and a nullable source id.
- **No echo.** Neither answer, nor a log line, nor an error contains the host, port, user, database, password, URL or the driver's text. The `400` issues are fixed sentences.
- **The URL form is accepted** by the test route too ("the same body"), so a script can check a URL before it stores it.

### 7. The key is derived on the server

`deriveSourceKey(name, taken)` in `@paneloom/catalog` (`src/source-key.ts`), pure, no Node API, used by the backend and by the app. Steps, in this order:

1. `name.normalize("NFC")`, lower case.
2. Transliterate Ukrainian and Russian Cyrillic letter by letter with a table (`а a`, `б b`, `в v`, `г h`, `ґ g`, `д d`, `е e`, `є ye`, `ж zh`, `з z`, `и y`, `і i`, `ї yi`, `й y`, `к k`, `л l`, `м m`, `н n`, `о o`, `п p`, `р r`, `с s`, `т t`, `у u`, `ф f`, `х kh`, `ц ts`, `ч ch`, `ш sh`, `щ shch`, `ь` and `ъ` and the apostrophes dropped, `ю yu`, `я ya`, `ы y`, `э e`, `ё yo`). This runs before step 3 on purpose: NFKD turns `й` into `и` plus a combining mark and `ї` into `і` plus a diaeresis, and removing the marks would then give the wrong letter.
3. `normalize("NFKD")`, remove `\p{M}` (so `é` is `e`, `ü` is `u`), then every run of characters outside `[a-z0-9]` becomes one `_`, and leading and trailing `_` are removed. This is the rule `sanitizeIdentifier` of the CSV loader already applies to column names, plus the Cyrillic table.
4. If nothing is left (Chinese, Arabic, only symbols), the base is `source`.
5. If it starts with a digit, prefix `s_`.
6. Cut to 32 characters and remove a trailing `_`.
7. If it is in `taken`, try `_2`, `_3`, ...: the base is cut so that base plus suffix is at most 32 characters (and a trailing `_` of the cut base is removed), until it is free.

The result always matches `^[a-z][a-z0-9_]{0,31}$`. Examples: `Shop orders` is `shop_orders`; `Production replica` is `production_replica`; `Продажі 2024` is `prodazhi_2024`; `2024 Sales` is `s_2024_sales`; `销售` is `source`; a second `Shop orders` is `shop_orders_2`; a name whose key is 32 characters long and is taken gets `..._2` with the base cut to 30.

**Why the server derives it (and the client sends no key).** The client could send the key it previewed, but then two admins creating a source with the same name at the same time would get `409 source_key_taken` on a field the person cannot see or edit. With no key in the request the server derives it against the keys it has and retries when the unique index refuses it (a derived key that loses the race is derived again, at most 5 times; an explicit key that loses it is `409` as today). `key` is still accepted when present, for scripts that name their sources (`409` when taken, `400` when it does not match the pattern), so no existing caller breaks.

**The hint is computed in the app, no preview route.** The dialog shows `Key: shop_orders` as the person types, using `deriveSourceKey(name, keysOfTheLoadedSources)` from the shared package. The loaded list already holds every key, so the preview is exact unless another admin created a source a moment earlier, and then the server's answer differs by a `_2` and the new source's key is the one the server returned. A `GET /sources/key?name=` route was rejected: a request per keystroke (or a debounce) for something the app can compute, one more route to guard and document, and it would still not be a promise (the race is the same). The cost is that the algorithm is in code the browser loads; it is a few dozen lines.

**Upload CSV too.** The Figma frame of Upload CSV has no Key either, and the CSV route has the same `key` query parameter, so it gets the same optional `key`, the same server derivation and the same hint under Name. To confirm: the owner's text names only Connect.

**The hint line.** `FormField` has one line under the control. Under Name it reads "Shown in Sources and in the chat." (the designer's text) while Name is empty, and "Shown in Sources and in the chat. Key: shop_orders" when it is not. To confirm with the designer, who drew the first sentence alone.

### 8. The key is immutable

Nothing changes in code: `PATCH` accepts only `currency`, and no route renames. The reason is written down as a requirement so a later rename cannot change the key: every stored dashboard has the key in `query.source` and the validator checks it (`unknown_source`), so a changed key would invalidate every dashboard of the source and change what the model is told. A rename is not a feature today; this change does not add one. When it is added it changes `name` only, and the dialog's hint ("Key: ...") does not apply to an existing source.

### 9. What the dialog does

- **Fields**: Name, Host, Port (prefilled `5432`), Database, User, Password; collapsed "Advanced": Schema, SSL mode, Currency. SSL mode is a select with the options "Default", "Disable", "Require" and "Verify full"; "Default" (the first, selected) sends no `sslmode`, so the server's rule applies; its hint reads "Default is Require, and Disable for localhost. Disable sends the password without encryption."; the others send `disable`, `require` and `verify-full`. The Advanced section is a native `details` element (`summary` "Advanced"), closed when the dialog opens. It opens by itself when a failure points at a field inside it (`schema_missing`, `ssl_required`, `ssl_unsupported`, `ssl_failed`) or a server `400` names `/schema`, so the field can take focus.
- **Test connection** validates Host, Port, Database, User and Password with the form policy (Name is not needed to test), sends the field body (no `name`, `key`, `currency`), and shows the result as a Notice above the footer: success "Connected" with "<user> can read <n> tables. Nothing was changed in the database." (the user is the text of the field; "1 table"; "at least n tables" when `truncated`); with `tables` 0 a warning "Connected, but nothing to read" ("<user> can connect, but the schema has no tables or views it can read. Check the user's rights."); failure "Couldn’t connect" with the sentence of the reason. Success is a status, failure an alert. The Notice is cleared when any field changes (it describes the values that were tested).
- **Connect** sends the same fields with `name`, `type`, `currency?` and no `key`, and shows a failure the same way. A `409` cannot come from a derived key; a `400` with a path is the error of that field (fixed sentences below).
- **Password and the DOM.** The Password field is a `PasswordField` (`autocomplete="off"`, "Show password" / "Hide password"). Its value exists only in the input. After any failed Test or Connect it is emptied and reports nothing until the next submit (the rule the URL had); after a successful Test it stays, so Connect does not ask again. No Notice, hint, title or attribute contains it. The user name appears in the success text, taken from the field, as text.
- **Focus.** After a failure focus goes to the field the reason points at (`host_unreachable` Host, `auth_failed` Password, `database_missing` Database, `schema_missing` Schema, `ssl_required`, `ssl_unsupported` and `ssl_failed` SSL mode) and stays on the pressed button for `other`; a success of Test leaves focus on "Test connection". The two buttons are disabled only while a request runs, and "Test connection" reads "Testing..." then. Cancel and Escape during a test abort the request.
- **The Connection URL is not in the app.** It stays in the API for scripts. The designer's frame has no such field, and the point of the change is that the client does not handle a credential string. A person who has a URL types its parts; an "advanced paste" would put the credential string back in the DOM. To confirm.
- **The `CREATE ROLE` snippet** and the "use a read-only role" paragraph leave the dialog: the frame has the User hint "Use a read-only role. Paneloom only reads data." and `docs/data-sources.md` and `docs/install.md` keep the statement.

Client validation messages (fixed sentences, no code): Name empty "Enter a name for this source."; Host empty "Enter the host name or IP address of the database server."; Host wrong "Enter only the host name or IP address, without postgres://, a port or a path."; Port wrong or empty "Enter a port number from 1 to 65535."; Database empty "Enter the name of the database."; Database wrong "The database name cannot contain / ? # ; : @ & = + $ or a comma."; User empty "Enter the database user."; Password empty "Enter the password of this user."; Schema wrong "Enter a schema name of up to 63 characters." The client checks emptiness and the obvious host mistakes (`://`, `/`, `@`, `?`, `#`, a space, `:` in a name that is not an IPv6 address) and leaves the rest to the server's `400`, shown on the field by its path.

## The key and the model (what was checked)

`grep` over `packages/model`, `packages/catalog`, `packages/backend`, `packages/evals`, `docs/model.md` and `docs/catalog.md`:

- The key is sent to the model as `source` in the schema block (`prompt.ts`: `{ source: input.source, tables: [...] }`, the backend passes `source.key`). The prompt tells the model "Use the `source` value of the data block" and the answer's `query.source` must equal it or the validator says `unknown_source`. The prompt builder only requires `source` to be 1 to 128 characters. So the model never needs the key to be meaningful: it copies an opaque token, and any value that matches the key pattern works. Nothing in the prompt, the catalog description or the evals depends on a key a person typed. The evals and the prompt tests use fixed keys (`crm`) of their own.
- The key is also inside every stored dashboard (`query.source`) and is the namespace of `toSourceSchema`. This is why it is immutable.
- "Copy for AI" prints the source's name, not its key (docs/security.md), so it is unaffected.
- **A consequence for the docs, not the code.** `docs/security.md` ("What the model sees") does not list the key among what leaves the machine, though it always did. With a derived key the key is words from the source name (`shop_orders`). The name itself is not sent. Add a clause: "the source's key (a short identifier made from its name)". `describeEgress` lists categories of data, not identifiers, and is unchanged.
- Derived keys can be a generic word (`source`, `orders`, `data`). A source `orders` with a table `orders` is possible today and the model handles it; the prompt calls them "source" and "table" in separate fields. No eval is added: an eval run is billed and this does not change a prompt. If the owner wants a measured check, it is one run of the existing generation cases with a seeded source called `source`.

## Risks

- **The `database` refusal list** (finding 3) is a limit of `pg-connection-string`, not of PostgreSQL. A person whose database name has one of those characters cannot connect through the fields or the URL; the message says which characters. Acceptable: such names are very rare.
- **Error classification reads driver text for two SSL cases.** A server that words the refusal differently is classified `auth_failed` (the person is sent to check the password). The tests pin the wordings of the PostgreSQL 16 image that CI uses; a managed service that words it otherwise is `other` or `auth_failed`, never a leak.
- **The probe is a port scanner for an admin.** `host_unreachable` against `auth_failed` tells an admin that something speaks PostgreSQL at an address. The URL form already told an admin that a connection worked or not; the new reasons make the answer finer. Controls: admin only, 20 probes a minute per actor, 10 s connect timeout, one connection at a time per request, no echo, a documented gap in `docs/threat-model.md`. The address policy is the same as before (none): the owner may later want `SOURCE_HOST_ALLOW`, which is not decided here.
- **Per-replica limit.** Two replicas allow 40 a minute per actor. Same as `RATE_LIMIT_MODEL`; documented.
- **`pg` 9** changes the meaning of `sslmode` values; the mapping test fails first (decision 2).
- **A local-network database without TLS fails on the first try** (the default is `require`): the person reads `ssl_unsupported` and chooses Disable. Accepted by the lead's review; the install docs say it. The list of local names is short on purpose: a longer list (all of `127.0.0.0/8`, `host.docker.internal`) would make the default plaintext for hosts that are not this process's own machine.
- **`dialog-notice` points here.** Its requirement "The connect and upload dialogs" says the two dialogs hold today's fields "until `connect-postgres-structured` and `replace-csv-source` land", and keeps the failure Notice at the top of the form "until those changes say otherwise". This change says otherwise for Connect (the result Notice sits above the footer, as drawn) and replaces the fields. It modifies no requirement of `dialog-notice`, so the two do not conflict; whichever archives second removes the stale clause of that sentence. `replace-csv-source` (not written yet) will meet this change's edit of the Upload CSV key.

## To confirm with the owner

1. ~~`sslmode` values and the default~~ decided by the lead's review of 2026-11-17: values `disable`, `require`, `verify-full`; omitted is `require`, `disable` for `localhost`, `127.0.0.1` and `::1` (decision 2).
2. `ssl_unsupported` and `ssl_failed` as the sixth and seventh reasons beside `ssl_required`, and `other` for the rest (decision 4).
3. Test connection also counts `POST /api/v1/sources` in the limit, default 20 a minute (decision 6).
4. No audit row for a test, only a log line (decision 6).
5. The key derivation also for Upload CSV, and Cyrillic transliterated rather than `source` (decision 7).
6. The Name hint reads "Shown in Sources and in the chat. Key: shop_orders" (decision 7).
7. The Connection URL leaves the app (decision 9).
8. "Test connection" is the designer's ghost button on the left of the footer; the owner's note said secondary.
9. Currency of Upload CSV (the frame drops it; this change leaves it where it is).
