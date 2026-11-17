## MODIFIED Requirements

### Requirement: Register a PostgreSQL source

`POST /api/v1/sources` with a JSON body SHALL register a PostgreSQL source. The body has the common keys `name` (1 to 80 characters without control characters, required), `type` (`"postgres"`, required), `key` (optional, see "The key of a source is derived from its name") and `currency` (optional), and the connection in exactly one of two forms: the URL form, `url` (a `postgres://` or `postgresql://` URL) and optionally `schema`; or the field form, `host`, `database`, `user` and `password` (required), `port`, `sslmode` and `schema` (optional), validated as "Connection details as separate fields" says. A request is in the field form when any of `host`, `port`, `database`, `user`, `password` or `sslmode` is present and in the URL form when `url` is present. A request in both forms SHALL be `400` `invalid_request` with an issue, "Send either url or the separate fields, not both.", at `/url` and at every field that was sent; a request in neither SHALL be `400` with the issue "Send url, or host, database, user and password." at `/url`. `schema` is optional in both forms, as the group 3 adapter accepts it, default `public`; no other key is allowed. The service SHALL connect through the `postgres` adapter of `@paneloom/data`, introspect once to prove the connection and the schema, store the source (the URL, given or assembled, encrypted, see `secrets`), and answer `201` with the source view, whose `key` is the key that was stored. Failure answers: `400` `invalid_request` (body invalid, with `issues`: `[{ path, message }]`, the messages being fixed sentences that never contain a value), `409` `source_key_taken` (an explicit `key` that is in use), `422` `source_unreachable` (the adapter could not connect, authenticate or find the schema; the message is generic, the body carries `reason` as "Connection failures have a reason" says, and neither SHALL repeat the URL, the host, the user, the password or the driver's message). The connection opened for the check SHALL be closed before the answer. A request SHALL count against `RATE_LIMIT_SOURCE_TEST` (see `rate-limits`).

`GET /api/v1/sources` SHALL answer `200` `{ "sources": [source view...] }` ordered by `createdAt` then `id`; `GET /api/v1/sources/:id` the source view or `404` `source_not_found` (also for an id that is not a UUID).

#### Scenario: Register with a URL

- **WHEN** `POST /api/v1/sources` is sent with `{ name: "CRM", type: "postgres", key: "crm", url: <the fixture URL> }`
- **THEN** the status is `201`, the body has exactly the keys `id`, `key`, `name`, `type`, `currency`, `createdAt` with `key` `"crm"` and `type` `"postgres"`, and `GET /api/v1/sources` lists exactly that source

#### Scenario: Register with the fields

- **WHEN** `POST /api/v1/sources` is sent with `{ name: "CRM", type: "postgres", host, port, database, user, password }` for the fixture database
- **THEN** the status is `201`, the body has the same keys with `key` `"crm"`, `GET /api/v1/sources/<id>/schema` lists the fixture's tables, and no response and no log line contains the host, the user or the password

#### Scenario: Both forms or neither

- **WHEN** a body has `url` and `host`, a body has `url` and `sslmode`, and a body has neither `url` nor any field
- **THEN** each response is `400` `invalid_request`, the first two with an issue at `/url` and at `/host` or `/sslmode`, the third with an issue at `/url`, and no source was stored

#### Scenario: An incomplete field form

- **WHEN** a body has only `host`
- **THEN** the response is `400` with the issue "Required." at `/database`, `/user` and `/password`

#### Scenario: Invalid bodies

- **WHEN** `POST /api/v1/sources` is sent with a body that is not JSON, with `key` `"CRM"`, `name` `""`, `type` `"mysql"`, `url` `"http://x"`, an extra key `"x"`, and with no connection at all
- **THEN** each response is `400` `invalid_request` and no source was stored

#### Scenario: Key taken

- **GIVEN** the source of the first scenario
- **WHEN** `key` `"crm"` is posted again
- **THEN** the status is `409` `source_key_taken`

#### Scenario: Unreachable

- **WHEN** `POST /api/v1/sources` is sent with a URL whose password is wrong, and with a URL whose port is closed, and with `schema` `"nope"`
- **THEN** each response is `422` `source_unreachable` with a `reason` (`auth_failed`, `host_unreachable`, `schema_missing`), and no response or log line contains the password or the URL

#### Scenario: Not found

- **WHEN** `GET /api/v1/sources/00000000-0000-4000-8000-000000000000` and `GET /api/v1/sources/x` are sent
- **THEN** both are `404` `source_not_found`

### Requirement: Upload a CSV

`POST /api/v1/sources/csv?name=<name>&key=<key>` (`key` optional, see "The key of a source is derived from its name") with `Content-Type: text/csv` (a charset parameter is allowed) and the file as the raw body SHALL load the file into the sandbox database through `loadCsv` of `@paneloom/data` (default limits, a new dataset id derived from a random value, `grantTo` the user name of `SANDBOX_READER_URL`), register a `csv` source (with the `key` that was sent, or the one derived from the name), and answer `201` with the source view including `dataset`. The optional header `x-paneloom-filename` is passed as the file name. Failure answers: `503` `csv_disabled` when the sandbox variables are not set; `415` `unsupported_media_type` for another content type; `400` `invalid_request` for a missing `name`, or an invalid `name` or `key` (same rules as above); `409` `source_key_taken` (only for a `key` that was sent); `413` `payload_too_large` above the byte limit (the body SHALL NOT be buffered beyond the limit); `422` `csv_invalid` when `loadCsv` rejects the file (the message carries the `DataError` code, for example `csv_too_many_rows`, never file content); and if registering fails after loading, the dataset SHALL be dropped. The `422` body SHALL also carry `reason`, the `DataError` code as a string (for example `csv_malformed`), and, when the error has one, `row`, the 1-based record number of `details.row` (the header being 1); it SHALL carry no other part of the file. `reason` and `row` are additive: the status, `error` and `message` are unchanged. The reader role of the sandbox SHALL be the connection used for queries on the source. A csv source SHALL never receive a writable connection.

#### Scenario: Upload

- **GIVEN** the sandbox configured and the body `id,name,amount\n1,a,10\n2,b,20\n`
- **WHEN** `POST /api/v1/sources/csv?key=sales&name=Sales` is sent with `Content-Type: text/csv`
- **THEN** the status is `201`, `type` is `"csv"`, `dataset.rowCount` is `2`, `dataset.columns` are `[{ name: "id", type: "number" }, { name: "name", type: "text" }, { name: "amount", type: "number" }]`, and `GET /api/v1/sources/<id>/schema` lists one table with those columns

#### Scenario: Upload without a key

- **GIVEN** the sandbox configured and the body of the first scenario
- **WHEN** `POST /api/v1/sources/csv?name=Shop%20orders` is sent, and then sent again
- **THEN** both are `201`, the first source has `key` `"shop_orders"` and the second `"shop_orders_2"`

#### Scenario: Disabled

- **GIVEN** a service started without the sandbox variables
- **WHEN** the same upload is sent
- **THEN** the status is `503` `csv_disabled`; and `POST /api/v1/sources` with `CRM` still works

#### Scenario: Wrong type and limits

- **WHEN** the upload is sent with `Content-Type: application/json`, and with a body of 52428801 bytes, and with a body that has 201 columns
- **THEN** the statuses are `415` `unsupported_media_type`, `413` `payload_too_large`, `422` `csv_invalid`; and no dataset or source remains

#### Scenario: The reason of a rejected file

- **WHEN** a file with 201 columns, and a file `a,b\n1,2,3\n`, and an empty body are uploaded
- **THEN** the three answers are `422` `csv_invalid` with `reason` `csv_too_many_columns`, `csv_malformed` (with `row` `2`) and `csv_empty`, and none carries a cell of the file

#### Scenario: Formulas are data

- **WHEN** a CSV whose first data cell is `=1+1` is uploaded and its schema is read
- **THEN** the upload succeeds and the cell is stored as the text `=1+1` (checked through a run of a widget that selects it, see `dashboards-api`)

## ADDED Requirements

### Requirement: Connection details as separate fields

In the field form of `POST /api/v1/sources` and of `POST /api/v1/sources/test` the service SHALL validate each value and build the URL itself; the client never sends a credential string. `host` SHALL be a string of 1 to 253 characters that is a DNS name (labels of 1 to 63 characters of `[A-Za-z0-9_-]` that do not start or end with `-`, separated by dots, one trailing dot allowed), an IPv4 address or an IPv6 address (with or without brackets, without a zone id); a value with whitespace, `://`, `@`, `/`, `?`, `#`, a port, a non-ASCII character or a last label of only digits that is not a dotted IPv4 address SHALL be refused. `port` SHALL be an integer from 1 to 65535 (default 5432; a string is refused). `database` SHALL be 1 to 63 characters without control characters and without any of `/ ? # ; : @ & = + $ ,`, and not `.` or `..`. `user` SHALL be 1 to 63 characters without control characters. `password` SHALL be 1 to 1024 characters, any character except NUL, and SHALL NOT be trimmed. `sslmode` SHALL be `disable`, `require` (encrypt, do not check the certificate) or `verify-full` (encrypt and check the certificate chain and the host name). When `sslmode` is omitted it SHALL be `disable` if the host, with one pair of brackets and one trailing dot removed and in lower case, is exactly `localhost`, `127.0.0.1` or `::1`, and `require` for every other host; an explicit `sslmode` SHALL always win, so `disable` to a remote host is accepted. The resolved value is the one written into the assembled URL. The URL form is not affected: a URL without `sslmode` connects as it did before. The service SHALL assemble a `postgresql://` URL with the user, the password, the host, the port, the database and the mapped `sslmode` in the places a connection URL has them, the user, the password and the database percent-encoded by `encodeURIComponent`, an IPv6 host in brackets, and `require` written as `sslmode=no-verify` (the value with which the driver encrypts without checking the certificate), and SHALL use the result exactly as it uses a URL that was sent: validate it, connect with it and store it encrypted. The URL SHALL be read back by the adapter's own URL parser as the same host, port, user, password and database. The assembled URL, the password and the other values SHALL NOT be returned, logged, put in an audit entry, an error or an issue message. The service SHALL apply no rule to the host beyond its syntax: a loopback, private or link-local address is allowed, as the host of a URL is.

#### Scenario: Characters that need encoding

- **WHEN** a source is registered with the user `a@b:c` and the password `p@ss:w/rd%20#?&=+ ü '"\`
- **THEN** the status is `201` and the connection that was made used exactly that user and password

#### Scenario: Hosts

- **WHEN** the hosts `db.internal`, `my_service`, `10.0.0.5`, `::1`, `[::1]`, `DB.Example.com` and `db.example.com.` are sent
- **THEN** each is accepted; and the hosts `postgres://h`, `user@h`, `h/x`, `h?x`, `h:5432`, `127.1`, `0x7f.1`, `a..b`, `-a.b`, `fe80::1%eth0`, `/var/run/postgresql`, `db.exämple.com`, an empty string and a 254-character name are each `400` at `/host`

#### Scenario: Ports

- **WHEN** `port` is `0`, `65536`, `"5432"` and `5432.5`, and when it is left out
- **THEN** the first four are `400` at `/port` and a missing port connects to 5432

#### Scenario: SSL modes

- **WHEN** `sslmode` is `"prefer"` and `"verify-ca"`
- **THEN** each is `400` at `/sslmode`; and `disable`, `require` and `verify-full` are accepted

#### Scenario: A remote host defaults to encryption

- **GIVEN** a server with TLS (self-signed certificate) reached by its container address, which is not `localhost`
- **WHEN** a source is registered and tested with the fields and no `sslmode`
- **THEN** the connection used TLS without checking the certificate (`require`), both answers are successful, and the stored URL carries `sslmode=no-verify`

#### Scenario: A local host defaults to plaintext

- **GIVEN** a server without TLS reached as `localhost`, `127.0.0.1`, `[::1]`, `LOCALHOST` and `localhost.`
- **WHEN** each is tested with the fields and no `sslmode`
- **THEN** every test is `200` (the connection used no TLS)

#### Scenario: Other loopback spellings are not local

- **WHEN** the host is `127.0.0.2`, `::ffff:127.0.0.1` or `host.docker.internal` and `sslmode` is omitted
- **THEN** the connection asks for TLS (`require`), and against a server without TLS the answer is `422` with `reason` `ssl_unsupported`

#### Scenario: An explicit mode wins

- **GIVEN** a server without TLS reached by its container address, which is not `localhost`
- **WHEN** a source is registered with `sslmode` `disable`
- **THEN** the status is `201`; and with `sslmode` omitted the same request is `422` with `reason` `ssl_unsupported`; and `sslmode` `disable` to `localhost` and `require` to `localhost` are both accepted

#### Scenario: The database name

- **WHEN** `database` is `a/b`, `a?b`, `.`, `..` and `my db`
- **THEN** the first four are `400` at `/database` and `my db` is accepted

#### Scenario: The password is not in a message

- **WHEN** a body has the password `pw-canary-1`, a `port` of `0` and a host of `x/y`
- **THEN** the `400` body does not contain `pw-canary-1`

### Requirement: Connection failures have a reason

A failure to connect in `POST /api/v1/sources` and `POST /api/v1/sources/test` SHALL be answered `422` with `{ "error": "source_unreachable", "message": <the fixed message>, "reason": <reason> }`, where `reason` is one of `host_unreachable` (the name did not resolve, the connection was refused, timed out or reset, or the host or network was unreachable), `auth_failed` (the user or password was refused, or the user may not connect), `database_missing` (no such database), `schema_missing` (no such schema, or no `USAGE` on it), `ssl_required` (the server refuses a connection without encryption), `ssl_unsupported` (the connection asked for encryption and the server has no SSL), `ssl_failed` (the TLS handshake or the certificate check failed) or `other`. `error` and `message` are unchanged and `reason` is additive. The reason SHALL come from the `details.reason` of the adapter's `DataError`; a missing or unknown value SHALL be `other`. `GET /api/v1/sources/:id/schema` SHALL keep its `502` `source_unreachable` without a `reason`.

#### Scenario: Wrong password

- **WHEN** a source is registered with a wrong password
- **THEN** the answer is `422` `source_unreachable` with `reason` `auth_failed` and the message of every other failure

#### Scenario: Wrong database

- **WHEN** the database does not exist on the server
- **THEN** the reason is `database_missing`

#### Scenario: Closed port and unknown name

- **WHEN** the port is closed (`127.0.0.1:1`) and when the host is `nonexistent.invalid`
- **THEN** both reasons are `host_unreachable`

#### Scenario: Wrong schema

- **WHEN** `schema` is `"nope"`, and when it is a schema the role has no `USAGE` on
- **THEN** both reasons are `schema_missing`

#### Scenario: Encryption

- **GIVEN** a server that accepts only TLS connections
- **WHEN** `sslmode` is `disable`, `require` and `verify-full` (the certificate is self-signed)
- **THEN** the reasons are `ssl_required`, none (the source is registered) and `ssl_failed`

#### Scenario: A server without encryption

- **GIVEN** a server that has no SSL, reached by an address that is not `localhost`
- **WHEN** `sslmode` is `require` and `verify-full`, and when it is omitted
- **THEN** each answer is `422` with `reason` `ssl_unsupported` (not `ssl_failed` and not `ssl_required`), and with `sslmode` `disable` the connection is made

#### Scenario: Nothing else in the answer

- **WHEN** any failure above is read
- **THEN** the body has exactly `error`, `message` and `reason`, and contains no host, port, user, database, password, URL or driver text

#### Scenario: The schema route

- **WHEN** the database of a registered source stops and its schema is requested
- **THEN** the answer is `502` `source_unreachable` with no `reason`

### Requirement: Test a connection

`POST /api/v1/sources/test` SHALL require the `admin` role and take the connection part of the body of `POST /api/v1/sources`: the URL form or the field form (validated as above), `schema` and optionally `type` (`"postgres"`); `name`, `key`, `currency` and any other key are `400` (unknown key). It SHALL connect through the `postgres` adapter, introspect the schema with the defaults (no samples, no values), close the connection, and answer `200` `{ "ok": true, "tables": <n> }` (`n` the number of tables, views and materialized views the role can read in the schema, and `"truncated": true` beside it when the introspection was cut), or `422` `source_unreachable` with a `reason` exactly as `POST /api/v1/sources` does. It SHALL NOT write a row to `sources`, encrypt anything or write an audit entry; it SHALL write one `info` log line holding the actor id, the outcome, the reason and the duration, and never the host, port, user, database, password or URL. The whole probe SHALL end within 20 seconds: when it does not, the connection SHALL be closed and the answer SHALL be `422` with `reason` `other`. The route SHALL count against `RATE_LIMIT_SOURCE_TEST` (see `rate-limits`). No answer, issue or log line SHALL contain a value of the request or the driver's text. Methods other than `POST` SHALL answer `405`.

#### Scenario: A working connection

- **GIVEN** the fixture database with 3 readable tables
- **WHEN** an admin posts its fields to `/api/v1/sources/test`
- **THEN** the answer is `200` `{ "ok": true, "tables": 3 }`, `sources` and `audit` have the same number of rows as before, and `GET /api/v1/sources` is unchanged

#### Scenario: The URL form

- **WHEN** an admin posts `{ url: <the fixture URL> }`
- **THEN** the answer is `200` `{ "ok": true, "tables": 3 }`

#### Scenario: A failure

- **WHEN** an admin posts the fields of a database with a wrong password, an unknown database, a closed port and an unknown schema
- **THEN** the answers are `422` `source_unreachable` with the reasons `auth_failed`, `database_missing`, `host_unreachable` and `schema_missing`, and nothing was stored

#### Scenario: Not an admin

- **WHEN** an `editor` and a `viewer` post a body that is not JSON to the route
- **THEN** both answers are `403` `forbidden`, before the body is read

#### Scenario: The connection part only

- **WHEN** the body has `name` or `key` or `currency`
- **THEN** the answer is `400` `invalid_request` with the issue "Unknown key." at that path

#### Scenario: A server that never answers

- **GIVEN** a TCP listener that accepts the connection and sends nothing
- **WHEN** its address is tested
- **THEN** the answer is `422` with `reason` `other` within 21 seconds and the listener sees the connection closed

#### Scenario: Nothing leaks

- **GIVEN** the canaries `host-canary.invalid`, `user-canary` and `pw-canary-9`
- **WHEN** a test with them fails and the log output and the answer are searched
- **THEN** none contains a canary or `postgres`

### Requirement: The key of a source is derived from its name

`key` SHALL be optional on `POST /api/v1/sources` and `POST /api/v1/sources/csv`. When it is absent the service SHALL derive it from `name` with `deriveSourceKey` of `@paneloom/catalog`: the name is made lower case and Unicode-normalised (NFC), Ukrainian and Russian Cyrillic letters are transliterated with a fixed table (before any decomposition, so `й` and `ї` keep their letters), the text is then decomposed (NFKD), combining marks are removed, every run of characters outside `[a-z0-9]` becomes one `_`, leading and trailing `_` are removed, an empty result is `source`, a result that starts with a digit gets the prefix `s_`, the result is cut to 32 characters (without a trailing `_`), and when the result is the key of an existing source `_2`, `_3`, ... is added, the base being cut so that the whole is at most 32 characters, until it is free. The result SHALL match `^[a-z][a-z0-9_]{0,31}$`. A derived key that is refused by the unique index (another request took it first) SHALL be derived again, at most 5 times. When `key` is present it SHALL be validated as before (`400` when it does not match the pattern, `409` `source_key_taken` when it is in use, never changed to another key). The answer SHALL carry the key in the source view. The key SHALL NOT change after the source is created: `PATCH /api/v1/sources/:id` SHALL keep accepting only `currency`, and no route SHALL change `key`. (Every stored dashboard has the key in `query.source`, and the model is told it as the `source` of the schema.)

#### Scenario: Slugs

- **WHEN** sources are registered without a key and the names `Shop orders`, `Production replica`, `Продажі 2024`, `2024 Sales`, `Café Münster` and `销售`
- **THEN** their keys are `shop_orders`, `production_replica`, `prodazhi_2024`, `s_2024_sales`, `cafe_munster` and `source`

#### Scenario: Collisions

- **WHEN** three sources are registered with the name `Shop orders`
- **THEN** their keys are `shop_orders`, `shop_orders_2` and `shop_orders_3`

#### Scenario: Truncation

- **GIVEN** a source named with 40 letters `a`, whose key is the 32 letters `a`
- **WHEN** a second source with the same name is registered
- **THEN** its key is 30 letters `a` followed by `_2`

#### Scenario: Two requests at once

- **WHEN** two sources with the same name are registered at the same time
- **THEN** both are `201` and their keys are different (`shop_orders` and `shop_orders_2`), and neither is `409`

#### Scenario: A key that was sent

- **WHEN** `key` `"sales"` is sent with the name `Shop orders`, and the same key is sent again
- **THEN** the first source has the key `sales`, and the second request is `409` `source_key_taken`; `key` `"Sales"` is `400` at `/key`

#### Scenario: The key never changes

- **WHEN** a source is patched with `{ key: "other" }`, with `{ name: "Other" }` and with `{ currency: "EUR" }`
- **THEN** the first two are `400` `invalid_request` and the third is `200`, and in every case the key is the one the source was created with
