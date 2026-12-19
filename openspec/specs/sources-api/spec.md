# sources-api Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Register a PostgreSQL source

`POST /api/v1/sources` with a JSON body SHALL register a PostgreSQL source. The body has the common keys `name` (1 to 80 characters without control characters, required), `type` (`"postgres"`, required), `key` (optional, see "The key of a source is derived from its name") and `currency` (optional), and the connection in exactly one of two forms: the URL form, `url` (a `postgres://` or `postgresql://` URL, checked as "The URL form is checked" says); or the field form, `host`, `database`, `user` and `password` (required), `port` and `sslmode` (optional), validated as "Connection details as separate fields" says. `schema` and `caCertificate` (see "A CA certificate for the server") are optional in both forms. A request is in the field form when any of `host`, `port`, `database`, `user`, `password` or `sslmode` is present and in the URL form when `url` is present. A request in both forms SHALL be `400` `invalid_request` with an issue, "Send either url or the separate fields, not both.", at `/url` and at every field that was sent; a request in neither SHALL be `400` with the issue "Send url, or host, database, user and password." at `/url`. `schema` is optional, as the group 3 adapter accepts it, default `public`; no other key is allowed. The service SHALL resolve the SSL mode ("The SSL mode of a connection"), connect through the `postgres` adapter of `@paneloom/data` (with the CA certificate when there is one), introspect once to prove the connection and the schema, store the source (the URL, given or assembled, with the resolved `sslmode` in it, encrypted, and the CA certificate encrypted, see `secrets`), and answer `201` with the source view, whose `key` is the key that was stored. Failure answers: `400` `invalid_request` (body invalid, with `issues`: `[{ path, message }]`, the messages being fixed sentences that never contain a value), `409` `source_key_taken` (an explicit `key` that is in use), `422` `source_unreachable` (the adapter could not connect, authenticate, verify the certificate or find the schema; the message is generic, the body carries `reason` as "Connection failures have a reason" says, and neither SHALL repeat the URL, the host, the user, the password, the certificate or the driver's message). The connection opened for the check SHALL be closed before the answer. A request SHALL count against `RATE_LIMIT_SOURCE_TEST` (per actor) but not against `RATE_LIMIT_SOURCE_TEST_GLOBAL` (see `rate-limits`), so that a flood of probes cannot stop an admin from registering a source.

`GET /api/v1/sources` SHALL answer `200` `{ "sources": [source view...] }` ordered by `createdAt` then `id`; `GET /api/v1/sources/:id` the source view or `404` `source_not_found` (also for an id that is not a UUID).

#### Scenario: Register with a URL

- **WHEN** `POST /api/v1/sources` is sent with `{ name: "CRM", type: "postgres", key: "crm", url: <the fixture URL, with a password> }`
- **THEN** the status is `201`, the body has exactly the keys `id`, `key`, `name`, `type`, `currency`, `hasCaCertificate`, `createdAt` with `key` `"crm"`, `type` `"postgres"` and `hasCaCertificate` `false`, and `GET /api/v1/sources` lists exactly that source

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

`POST /api/v1/sources/csv?name=<name>&key=<key>` (`key` optional, see "The key of a source is derived from its name") with `Content-Type: text/csv` or `text/tab-separated-values` (a charset parameter is allowed) and the file as the raw body SHALL load the file into the sandbox database through `loadCsv` of `@paneloom/data` (default limits, a new dataset id derived from a random value, `grantTo` the user name of `SANDBOX_READER_URL`), register a `csv` source (with the `key` that was sent, or the one derived from the name), and answer `201` with the source view including `dataset`. The optional header `x-paneloom-filename` is passed as the file name. Failure answers: `503` `csv_disabled` when the sandbox variables are not set; `415` `unsupported_media_type` for another content type (neither the content type nor the file name is checked beyond that: the delimiter, a comma, semicolon, tab or pipe, is detected from the file by the loader); `400` `invalid_request` for a missing `name`, or an invalid `name` or `key` (same rules as above); `409` `source_key_taken` (only for a `key` that was sent); `413` `payload_too_large` above the byte limit (the body SHALL NOT be buffered beyond the limit); `422` `csv_invalid` when `loadCsv` rejects the file (the message carries the `DataError` code, for example `csv_too_many_rows`, never file content); and if registering fails after loading, the dataset SHALL be dropped. The `422` body SHALL also carry `reason`, the `DataError` code as a string (for example `csv_malformed`), and, when the error has one, `row`, the 1-based record number of `details.row` (the header being 1); it SHALL carry no other part of the file. `reason` and `row` are additive: the status, `error` and `message` are unchanged. The reader role of the sandbox SHALL be the connection used for queries on the source. A csv source SHALL never receive a writable connection.

#### Scenario: Upload

- **GIVEN** the sandbox configured and the body `id,name,amount\n1,a,10\n2,b,20\n`
- **WHEN** `POST /api/v1/sources/csv?key=sales&name=Sales` is sent with `Content-Type: text/csv`
- **THEN** the status is `201`, `type` is `"csv"`, `dataset.rowCount` is `2`, `dataset.columns` are `[{ name: "id", type: "number" }, { name: "name", type: "text" }, { name: "amount", type: "number" }]`, and `GET /api/v1/sources/<id>/schema` lists one table with those columns

#### Scenario: Upload without a key

- **GIVEN** the sandbox configured and the body of the first scenario
- **WHEN** `POST /api/v1/sources/csv?name=Shop%20orders` is sent, and then sent again
- **THEN** both are `201`, the first source has `key` `"shop_orders"` and the second `"shop_orders_2"`

#### Scenario: Tab separated

- **GIVEN** the sandbox configured and the body `id\tname\n1\ta\n2\tb\n`
- **WHEN** `POST /api/v1/sources/csv?name=Tsv` is sent with `Content-Type: text/tab-separated-values` and `x-paneloom-filename: data.tsv`, and again with `Content-Type: text/csv` and the same body
- **THEN** both answers are `201` with `dataset.columns` `id` and `name` and `dataset.rowCount` `2`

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

### Requirement: Delete a source

`DELETE /api/v1/sources/:id` SHALL answer `204` and remove the source when no dashboard refers to it; for a `csv` source it SHALL also drop the dataset from the sandbox. If a dashboard refers to it the answer SHALL be `409` `source_in_use` and nothing changes. An unknown id is `404` `source_not_found`.

#### Scenario: Delete

- **WHEN** a source without dashboards is deleted and then fetched
- **THEN** the delete is `204` and the fetch `404`; for a csv source the sandbox schema of its dataset no longer exists

#### Scenario: In use

- **GIVEN** a dashboard that was generated for the source
- **WHEN** the source is deleted
- **THEN** the status is `409` `source_in_use` and the source is still listed

### Requirement: Schema

`GET /api/v1/sources/:id/schema?samples=<n>` SHALL answer `200` with the group 3 `Schema` of the source, obtained by introspection with `redactDefaults: true`, the redactions of the stored settings (`redactColumns`) and `samples` (an integer from 0 to 5, default `0`; another value is `400` `invalid_request`). Sample values are raw rows of the source: they appear only when `samples` is above 0, only for an `editor` or an `admin` (a `viewer` asking for `samples` above 0 gets `403` `forbidden`; `samples=0` or none stays open to a `viewer`), only while the setting "Send sample values" (`includeSamples`) is on (with it off the answer has no samples, whatever the role), and never for redacted columns. Every redacted column SHALL also carry `hiddenBy`: `"pattern"` when the built-in name pattern (`SENSITIVE`, always on) hides it, otherwise `"setting"` (it is in `redactColumns`); a column hidden by both is `pattern`. The answer has no other new key and nothing is written to the source. Reading the schema SHALL answer a failure by its kind, as “Schema read failures” says: the source cannot be reached is `502` `source_unreachable`, the time limit is `504` `query_timeout`, any other failure of the source is `502` `source_error`.

#### Scenario: Schema of the CRM source

- **WHEN** `GET /api/v1/sources/<id>/schema` is sent for the registered `CRM`
- **THEN** the body has `namespace` `"crm"` and one table `leads` whose columns `id`, `name`, `stage`, `amount`, `created_at`, `closed` have the logical types of `packages/catalog/fixtures/source-schema.crm.json`, and no column has a `samples` key

#### Scenario: Samples and redaction

- **GIVEN** the settings `redactColumns` `["name"]`
- **WHEN** the schema is requested with `samples=2`, and with `samples=6`
- **THEN** the first has at most 2 samples for each non-redacted column and none for `name` (which carries `redacted: true`), the second is `400` `invalid_request`

#### Scenario: Samples are for editors and follow the setting

- **GIVEN** `includeSamples` is off, then on
- **WHEN** an `editor` asks for `samples=3`, and a `viewer` asks for `samples=3` and for no samples
- **THEN** the editor's answer has no samples while the setting is off and samples while it is on; the viewer's first request is `403` and the second `200` without samples

#### Scenario: Source goes away

- **GIVEN** the database of the source stopped
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_unreachable` and the service still answers `/livez` `200`

#### Scenario: Schema read timeout

- **GIVEN** a source whose catalog query hits the time limit
- **WHEN** the schema is requested
- **THEN** the status is `504` `query_timeout` with the message "The query took too long.", not `source_unreachable`

#### Scenario: Schema read permission denied

- **GIVEN** a source whose database user may not read a catalog table the introspection needs
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_error` with the message "The data source returned an error." and the body has no text of the driver

#### Scenario: Schema read execution failure

- **GIVEN** a source whose catalog query fails with an error that is neither a connection failure nor a timeout
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_error`, the service still answers `/livez` `200`, and one `warn` log line names the code `execution_failed`

#### Scenario: Why a column is hidden

- **GIVEN** the settings `redactColumns` `["leads.name"]` and a column `card_type`
- **WHEN** the schema is requested
- **THEN** `name` has `redacted: true` and `hiddenBy: "setting"`, `card_type` has `redacted: true` and `hiddenBy: "pattern"`, and a column that is not hidden has neither key

### Requirement: Settings

`GET /api/v1/settings` SHALL answer `200` `{ includeSamples: boolean, redactColumns: string[], model: { provider, location, target (`admin` only; absent for `viewer` and `editor`), categories: { schema: true, request: true, samples: boolean }, allowRemote: boolean, model: string } }`: the first two from the store (defaults `false` and `[]`), `model` from the configured provider through `describeEgress` (with `includeSamples` of the stored settings), `allowRemote` from `MODEL_ALLOW_REMOTE` and `model` the configured model name. `PUT /api/v1/settings` with `{ includeSamples, redactColumns }` (both required, no other key; `redactColumns` at most 100 strings of 1 to 128 characters without control characters) SHALL store them and answer `200` with the same body as `GET`. `allowRemote` cannot be changed through the API. The call SHALL NOT contact the model.

#### Scenario: Defaults

- **WHEN** `GET /api/v1/settings` is sent with `OLLAMA_HOST` `http://127.0.0.1:11434`
- **THEN** the body is `{ includeSamples: false, redactColumns: [], model: { provider: "ollama", location: "local", target: <the egress target of the provider>, categories: { schema: true, request: true, samples: false }, allowRemote: false, model: "llama3.1:8b" } }`

#### Scenario: Update

- **WHEN** `PUT /api/v1/settings` is sent with `{ includeSamples: true, redactColumns: ["email"] }`
- **THEN** the answer and a later `GET` have `includeSamples` `true`, `redactColumns` `["email"]` and `model.categories.samples` `true`, also after a restart of the service

#### Scenario: Invalid

- **WHEN** `PUT /api/v1/settings` is sent with `{ includeSamples: "yes", redactColumns: [] }`, with `{ includeSamples: true }`, and with `{ includeSamples: true, redactColumns: [], allowRemote: true }`
- **THEN** each is `400` `invalid_request` and the settings are unchanged

#### Scenario: Remote host

- **GIVEN** a service started with `OLLAMA_HOST` `https://models.example.com` and without `MODEL_ALLOW_REMOTE`
- **WHEN** `GET /api/v1/settings` is sent
- **THEN** `model.location` is `"remote"` and `model.allowRemote` is `false`

### Requirement: A source has an optional currency

`sources` SHALL have a nullable `currency` (migration `0009_source_currency.sql`), `NULL` or three upper-case letters, and an upgrade fixture generation SHALL cover the migration. Every route that returns a source SHALL return `currency` (a code or `null`). `POST /api/v1/sources` and `POST /api/v1/sources/csv` SHALL accept an optional `currency` (a query parameter for the CSV route). `PATCH /api/v1/sources/:id` SHALL be admin only, accept `{ currency }` (a code or `null`) and `{ name }` (see "A source can be renamed"), alone or together, and no other key, answer the updated source and answer 404 `source_not_found` for an unknown id. A code SHALL be valid only when `Intl.supportedValuesOf("currency")` contains it; any other value or key SHALL be 400 `invalid_request` with its path. A change SHALL be written to the structured log with the source id, the code and the actor id.

#### Scenario: Set and clear

- **WHEN** an admin patches a source with `{ currency: "EUR" }` and then `{ currency: null }`
- **THEN** the source reads `EUR` and then `null`, and `GET /sources` shows the same

#### Scenario: An invalid code

- **WHEN** the body has `currency` "EURO", "eur" or "XXQ"
- **THEN** the answer is 400 `invalid_request` at `/currency` and the source is unchanged

#### Scenario: Not an admin

- **WHEN** an editor patches a source
- **THEN** the answer is 403

#### Scenario: Create with a currency

- **WHEN** an admin creates a source with `currency` "USD"
- **THEN** the created source has `currency` "USD"

### Requirement: One CSV upload at a time

A replica SHALL load at most one CSV file at a time (a file is held in memory while it is parsed and loaded). `POST /api/v1/sources/csv` SHALL take the single slot of the process after its query is validated and before it reads the body or touches the database; when the slot is taken it SHALL answer `429` `csv_busy` at once, without reading the body and without creating anything. The slot SHALL be released when the request ends, whatever the outcome. Every route that loads a CSV file SHALL use the same slot. `429` SHALL be listed for the route in the OpenAPI document.

#### Scenario: A second upload while one runs

- **GIVEN** an upload whose body has been started and not finished
- **WHEN** a second `POST /api/v1/sources/csv` is sent
- **THEN** it answers `429` `csv_busy` and no source or dataset is created for it; when the first upload ends, a third upload succeeds

#### Scenario: A rejected file frees the slot

- **WHEN** an upload is rejected (`422`) and another is sent after it
- **THEN** the other is not `429`

#### Scenario: A padded file is refused

- **WHEN** a file of a 200-column header and a million rows of one cell is uploaded
- **THEN** the answer is `422` `csv_invalid` with `reason` `csv_too_many_cells` and the service keeps answering

### Requirement: A source whose role can change data is refused, one that can create tables is warned about

`POST /api/v1/sources` SHALL, after the introspection that proves the connection and before anything is stored, open one connection to the source and read `describeSession()`. When `roleCanChangeData` is `true` (the role is a superuser, has `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on a table of the schema, or is a member, direct or indirect, of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`) the answer SHALL be `422` `{ "error": "source_role_writable", "message": "This database user can change data. Use a read-only role." }`, nothing SHALL be stored, and the connection SHALL be closed. The body SHALL NOT contain the URL, the host, the user, the password or the driver's text. A failure of the check itself SHALL be `422` `source_unreachable` (with a `reason` as "Connection failures have a reason" says). When the role cannot change data but `roleCanCreate` is `true` (`CREATE` on the schema or on the database) the source SHALL be stored with the warning, and the source view SHALL carry `warnings: [{ "code": "role_can_create", "schema": <the schema> }]` in the `201` and in every later read ("A source keeps its role warnings"); without such a role the field SHALL be absent. Sources that are already stored SHALL NOT be checked again. The route `POST /api/v1/sources/test` (change `connect-postgres-structured`) SHALL apply the same check and the same refusal.

#### Scenario: A role with a write privilege

- **GIVEN** a role with `INSERT` on a table of the schema, and likewise one with `UPDATE`, `DELETE` and `TRUNCATE`
- **WHEN** the source is posted with its URL
- **THEN** each answer is `422` `source_role_writable` with the message above, the body contains neither the password nor the role name, and no source was added

#### Scenario: A superuser

- **WHEN** the source is posted with a superuser's URL
- **THEN** the answer is `422` `source_role_writable`

#### Scenario: A member of a server-file role

- **GIVEN** a role that has no write privilege and is a member of `pg_read_server_files` (directly, or through a group it inherits from, or with `NOINHERIT`)
- **WHEN** the source is posted
- **THEN** the answer is `422` `source_role_writable`

#### Scenario: A role that can only create

- **GIVEN** a role with `SELECT` on the schema's tables and `CREATE` on the schema
- **WHEN** the source is posted
- **THEN** the answer is `201` and the source view has `warnings` `[{ code: "role_can_create", schema }]`; a later `GET /api/v1/sources` and `GET /api/v1/sources/:id` have the same `warnings`, also after the service is restarted

#### Scenario: A read-only role

- **WHEN** the source is posted with a role that has only `SELECT`
- **THEN** the answer is `201` without `warnings`, the list has none for it, and no session of the service is left open on the source

### Requirement: One shared pool per source

The service SHALL open at most one connection pool per source and replica and reuse it for every run, schema read and validation of that source, instead of opening one for each call. The pool SHALL hold at most `SOURCE_POOL_SIZE` (default 8, an integer from 1 to 100, another value a configuration error naming the variable) sessions to the source; further calls wait for a free session within the connect timeout. It SHALL be found by the id of the source, never by its address or credentials, and the decrypted address SHALL be used only to open it and SHALL NOT be stored in the registry, a key, a log line or an error. A pool SHALL be closed when its source is deleted, when the stored address, schema or dataset of the source changed (the next call opens a new one), when nobody used it for 5 minutes, and on shutdown. The sessions SHALL keep every setting of the read-only enforcement of the Postgres adapter.

#### Scenario: Reuse

- **WHEN** four runs of one source follow each other
- **THEN** the same database session serves all four and the source sees no new connection for runs two to four

#### Scenario: Bound

- **GIVEN** `SOURCE_POOL_SIZE=2`
- **WHEN** six runs of the source are in flight
- **THEN** the source never has more than 2 sessions of `paneloom-source`

#### Scenario: Close on delete

- **WHEN** the source is deleted
- **THEN** its sessions are gone within a second

### Requirement: Connection details as separate fields

In the field form of `POST /api/v1/sources` and of `POST /api/v1/sources/test` the service SHALL validate each value and build the URL itself; the client never sends a credential string. `host` SHALL be a string of 1 to 253 characters that is a DNS name (labels of 1 to 63 characters of `[A-Za-z0-9_-]` that do not start or end with `-`, separated by dots, one trailing dot allowed), an IPv4 address or an IPv6 address (with or without brackets, without a zone id); a value with whitespace, `://`, `@`, `/`, `?`, `#`, a port, a non-ASCII character or a last label of only digits that is not a dotted IPv4 address SHALL be refused, and so SHALL a value that starts with `/` (a Unix socket path). `port` SHALL be an integer from 1 to 65535 (default 5432; a string is refused). `database` SHALL be 1 to 63 characters without control characters and without any of `/ ? # ; : @ & = + $ ,`, and not `.` or `..`. `user` SHALL be 1 to 63 characters without control characters. `password` SHALL be 1 to 1024 characters, any character except NUL, and SHALL NOT be trimmed. `sslmode` SHALL be one of the values of "The SSL mode of a connection", and the value used is the one that requirement resolves. The service SHALL assemble a `postgresql://` URL with the user, the password, the host, the port, the database and the resolved `sslmode` (`verify-full`, `no-verify` or `disable`, written as it is, with no mapping) in the places a connection URL has them, the user, the password and the database percent-encoded by `encodeURIComponent`, and an IPv6 host in brackets, and SHALL use the result exactly as it uses a URL that was sent: validate it, connect with it and store it encrypted. The URL SHALL be read back by the adapter's own URL parser as the same host, port, user, password and database. The assembled URL, the password and the other values SHALL NOT be returned, logged, put in an audit entry, an error or an issue message. The service SHALL apply no rule to the host beyond its syntax and the refusal of a socket path: a loopback, private or link-local address is allowed, as the host of a URL is.

#### Scenario: Characters that need encoding

- **WHEN** a source is registered with the user `a@b:c` and the password `p@ss:w/rd%20#?&=+ ü '"\`
- **THEN** the status is `201` and the connection that was made used exactly that user and password

#### Scenario: Hosts

- **WHEN** the hosts `db.internal`, `my_service`, `10.0.0.5`, `::1`, `[::1]`, `DB.Example.com` and `db.example.com.` are sent
- **THEN** each is accepted; and the hosts `postgres://h`, `user@h`, `h/x`, `h?x`, `h:5432`, `127.1`, `0x7f.1`, `a..b`, `-a.b`, `fe80::1%eth0`, `/var/run/postgresql`, `/tmp`, `db.exämple.com`, an empty string and a 254-character name are each `400` at `/host`

#### Scenario: Ports

- **WHEN** `port` is `0`, `65536`, `"5432"` and `5432.5`, and when it is left out
- **THEN** the first four are `400` at `/port` and a missing port connects to 5432

#### Scenario: The database name

- **WHEN** `database` is `a/b`, `a?b`, `.`, `..` and `my db`
- **THEN** the first four are `400` at `/database` and `my db` is accepted

#### Scenario: The assembled URL carries the resolved mode

- **WHEN** a source is registered with the fields and `sslmode` omitted for a remote host, with `no-verify`, and with `disable`
- **THEN** the URLs that were read back by the adapter's parser (in a unit test of the builder) carry `sslmode=verify-full`, `sslmode=no-verify` and `sslmode=disable`

#### Scenario: The password is not in a message

- **WHEN** a body has the password `pw-canary-1`, a `port` of `0` and a host of `x/y`
- **THEN** the `400` body does not contain `pw-canary-1`

### Requirement: Connection failures have a reason

A failure to connect in `POST /api/v1/sources` and `POST /api/v1/sources/test` SHALL be answered `422` with `{ "error": "source_unreachable", "message": <the fixed message>, "reason": <reason> }`, where `reason` is one of `host_unreachable` (the name did not resolve, the connection was refused, timed out or reset, or the host or network was unreachable), `auth_failed` (the user or password was refused, or the user may not connect), `database_missing` (no such database), `schema_missing` (no such schema, or no `USAGE` on it), `ssl_required` (the server refuses a connection without encryption), `ssl_unsupported` (the connection asked for encryption and the server has no SSL), `certificate_untrusted` (the server's certificate could not be verified: it is self-signed or signed by an authority that is not trusted, it is expired, or its name does not match the host), `ssl_failed` (any other failure of the TLS handshake) or `other`. `error` and `message` are unchanged and `reason` is additive. The reason SHALL come from the `details.reason` of the adapter's `DataError`; a missing or unknown value SHALL be `other`. `GET /api/v1/sources/:id/schema` SHALL keep its `502` `source_unreachable` without a `reason`.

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

#### Scenario: A server that accepts only encryption

- **GIVEN** a server that accepts only TLS connections, with a self-signed certificate
- **WHEN** `sslmode` is `disable`, `no-verify`, `verify-full` without a CA certificate, and `verify-full` with the PEM of that certificate as `caCertificate`
- **THEN** the reasons are `ssl_required`, none (the source is registered), `certificate_untrusted` and none (the source is registered)

#### Scenario: A certificate for another name

- **GIVEN** the same server reached by an address its certificate does not name, with the right `caCertificate`
- **WHEN** `sslmode` is `verify-full`
- **THEN** the reason is `certificate_untrusted`

#### Scenario: A server without encryption

- **GIVEN** a server that has no SSL, reached by an address that is not `localhost`
- **WHEN** `sslmode` is `verify-full` and `no-verify`, and when it is omitted
- **THEN** each answer is `422` with `reason` `ssl_unsupported` (not `ssl_failed` and not `ssl_required`), and with `sslmode` `disable` the connection is made

#### Scenario: Nothing else in the answer

- **WHEN** any failure above is read
- **THEN** the body has exactly `error`, `message` and `reason`, and contains no host, port, user, database, password, URL, certificate or driver text

#### Scenario: The schema route

- **WHEN** the database of a registered source stops and its schema is requested
- **THEN** the answer is `502` `source_unreachable` with no `reason`

### Requirement: Test a connection

`POST /api/v1/sources/test` SHALL require the `admin` role and take the connection part of the body of `POST /api/v1/sources` in the field form only: `host`, `database`, `user` and `password` (required), `port`, `sslmode`, `schema` and `caCertificate` (optional, validated as above) and optionally `type` (`"postgres"`). A body with `url` SHALL be `400` `invalid_request` with the issue "Send the separate fields here: host, database, user and password." at `/url`, before any connection is made; `name`, `key`, `currency` and any other key are `400` (unknown key). It SHALL connect through the `postgres` adapter, introspect the schema with the defaults (no samples, no values), close the connection, and answer `200` `{ "ok": true, "tables": <n> }` (`n` the number of tables, views and materialized views the role can read in the schema, and `"truncated": true` beside it when the introspection was cut),, and `"capabilities": { "estimate": false }` beside it under the same rule as the source view: when the deployment's cost guard is on (`QUERY_MAX_COST` or `QUERY_MAX_ESTIMATED_ROWS` is not `0`, see `query-cost-guard`) and the adapter of the type cannot estimate its queries, and absent in every other case; the rule is the one of "The source view says when the cost guard cannot check a source" of `mysql-adapter`, it is the same for every `type`, and the answer carries nothing else about the plan or the server), or `422` `source_unreachable` with a `reason` exactly as `POST /api/v1/sources` does. It SHALL NOT write a row to `sources`, encrypt anything or write an audit entry; it SHALL write one `info` log line holding the actor id, the outcome, the reason and the duration, and never the host, port, user, database, password, certificate or URL. The whole probe SHALL end within 20 seconds: when it does not, the connection SHALL be closed and the answer SHALL be `422` with `reason` `other`. The route SHALL count against `RATE_LIMIT_SOURCE_TEST` and `RATE_LIMIT_SOURCE_TEST_GLOBAL` (see `rate-limits`). No answer, issue or log line SHALL contain a value of the request or the driver's text. Methods other than `POST` SHALL answer `405`.

#### Scenario: A working connection

- **GIVEN** the fixture database with 3 readable tables
- **WHEN** an admin posts its fields to `/api/v1/sources/test`
- **THEN** the answer is `200` `{ "ok": true, "tables": 3 }`, `sources` and `audit` have the same number of rows as before, and `GET /api/v1/sources` is unchanged

#### Scenario: The URL form is not accepted

- **WHEN** an admin posts `{ url: <the fixture URL> }`, and `{ url, host, database, user, password }`
- **THEN** both answers are `400` `invalid_request` with the issue "Send the separate fields here: host, database, user and password." at `/url`, and no connection was made

#### Scenario: A failure

- **WHEN** an admin posts the fields of a database with a wrong password, an unknown database, a closed port and an unknown schema
- **THEN** the answers are `422` `source_unreachable` with the reasons `auth_failed`, `database_missing`, `host_unreachable` and `schema_missing`, and nothing was stored

#### Scenario: With a CA certificate

- **GIVEN** a server with a self-signed certificate
- **WHEN** an admin posts its fields with `sslmode` omitted and no `caCertificate`, and then with `caCertificate` the PEM of its certificate
- **THEN** the first answer is `422` with `reason` `certificate_untrusted` and the second is `200`, and neither answer nor the log contains the PEM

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

#### Scenario: The test answer says when the cost guard cannot check the source

- **GIVEN** `QUERY_MAX_COST` `1000000` and a type whose adapter has no `estimate`
- **WHEN** an admin posts the fields of such a source to `/api/v1/sources/test`
- **THEN** the answer is `200` `{ "ok": true, "tables": <n>, "capabilities": { "estimate": false } }`; with `QUERY_MAX_COST` `0` and `QUERY_MAX_ESTIMATED_ROWS` `0`, or for a type whose adapter can estimate, the answer has no `capabilities`

### Requirement: The key of a source is derived from its name

`key` SHALL be optional on `POST /api/v1/sources` and `POST /api/v1/sources/csv`. When it is absent the service SHALL derive it from `name` with `deriveSourceKey` of `@paneloom/catalog`: the name is made lower case and Unicode-normalised (NFC), Ukrainian and Russian Cyrillic letters are transliterated with a fixed table (before any decomposition, so `й` and `ї` keep their letters), the text is then decomposed (NFKD), combining marks are removed, every run of characters outside `[a-z0-9]` becomes one `_`, leading and trailing `_` are removed, an empty result is `source`, a result that starts with a digit gets the prefix `s_`, the result is cut to 32 characters (without a trailing `_`), and when the result is the key of an existing source `_2`, `_3`, ... is added, the base being cut so that the whole is at most 32 characters, until it is free. The result SHALL match `^[a-z][a-z0-9_]{0,31}$`. A derived key that is refused by the unique index (another request took it first) SHALL be derived again, at most 5 times. When `key` is present it SHALL be validated as before (`400` when it does not match the pattern, `409` `source_key_taken` when it is in use, never changed to another key). The answer SHALL carry the key in the source view. The key SHALL NOT change after the source is created: `PATCH /api/v1/sources/:id` SHALL accept `name` and `currency` but never `key`, and no route SHALL change `key`. (Every stored dashboard has the key in `query.source`, and the model is told it as the `source` of the schema.)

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
- **THEN** the first is `400` `invalid_request` and the other two are `200`, and in every case the key is the one the source was created with

### Requirement: A source keeps its role warnings

`sources` SHALL have a nullable `jsonb` column `role_warnings` (in the migration that adds `ca_ciphertext`, see "A source stores its CA certificate" of `connect-postgres-tls-hardening`) that holds the warnings computed when the source was connected, an array of `{ "code": string, "schema": string }` (today only `role_can_create`), and `NULL` for a source without a warning, for every `csv` source and for every source stored before the column existed. The source view of a `postgres` source SHALL carry `warnings` with that array when it has at least one element, in every route that returns a source (`POST /api/v1/sources`, `GET /api/v1/sources`, `GET /api/v1/sources/:id`), and SHALL NOT carry the key otherwise. The array SHALL hold a code and a schema name only. A source is not checked again after it is stored; to refresh the warning it is registered again.

#### Scenario: Stored and returned

- **GIVEN** a source registered with a role that can create tables in `crm`
- **WHEN** `GET /api/v1/sources` and `GET /api/v1/sources/<id>` are read, also after a restart of the service
- **THEN** both have `warnings: [{ code: "role_can_create", schema: "crm" }]`, and the column holds the same array

#### Scenario: No warning

- **GIVEN** a source with a read-only role, a `csv` source and a source stored before the migration
- **WHEN** they are read
- **THEN** none has a `warnings` key, and the column is `NULL` for each

### Requirement: The SSL mode of a connection

`sslmode` (a field of the field form, and the query parameter of the URL in the URL form) SHALL be one of `verify-full` (encrypt, check the certificate chain against the trusted authorities and check that the certificate names the host), `no-verify` (encrypt, do not check the certificate: it does not stop an attacker between the service and the database) or `disable` (no encryption: the password and the data cross the network in clear and nothing stops an attacker between the service and the database). Any other value, `require`, `prefer`, `verify-ca` and `allow` included, SHALL be refused with `400` `invalid_request`, "Use verify-full, no-verify or disable." at `/sslmode` (field form) or "The sslmode of the URL must be verify-full, no-verify or disable." at `/url` (URL form). (`require` is not accepted as an alias: libpq reads it as "encrypt without verifying" and the driver reads it as `verify-full`, so a script could not tell which one it got. It was in the first spec of the structured fields and never shipped.) When `sslmode` is absent the service SHALL resolve it as follows: `verify-full` when a `caCertificate` is sent; otherwise `disable` if the host (of the field or of the URL), with one pair of brackets and one trailing dot removed and in lower case, is exactly `localhost`, `127.0.0.1` or `::1`; otherwise `verify-full`. An explicit `sslmode` SHALL always win, so `disable` to a remote host is accepted. The resolved value SHALL be the one in the URL that is stored, so the stored URL never depends on this rule afterwards: the URL form without `sslmode` gets the parameter added to its query and the rest of the URL is kept as it was written. Before the URL is used or stored, the service SHALL read it back with the adapter's own URL parser and SHALL refuse the request (`400` at `/url`, "The URL could not be completed with an SSL mode. Check it.") unless the `sslmode` that the parser finds is exactly the resolved one (a mode that lands anywhere but in the query, as in a fragment, would otherwise read as no mode and connect without encryption). The two forms and `POST /api/v1/sources/test` SHALL resolve in the same way.

#### Scenario: A remote host defaults to verification

- **GIVEN** a server with TLS and a self-signed certificate reached by its container address, which is not `localhost`
- **WHEN** the fields are tested and registered with no `sslmode` and no `caCertificate`
- **THEN** both answers are `422` with `reason` `certificate_untrusted`, and with `caCertificate` the PEM of its certificate both succeed and the stored URL carries `sslmode=verify-full`

#### Scenario: A local host defaults to plaintext

- **GIVEN** a server without TLS reached as `localhost`, `127.0.0.1`, `[::1]`, `LOCALHOST` and `localhost.`
- **WHEN** each is tested with the fields and no `sslmode`
- **THEN** every test is `200` (the connection used no TLS)

#### Scenario: Other loopback spellings are not local

- **WHEN** the host is `127.0.0.2`, `::ffff:127.0.0.1` or `host.docker.internal` and `sslmode` is omitted
- **THEN** the connection asks for TLS with verification (`verify-full`), and against a server without TLS the answer is `422` with `reason` `ssl_unsupported`

#### Scenario: A CA certificate means verification

- **WHEN** the host is `localhost`, `sslmode` is omitted and `caCertificate` is sent
- **THEN** the mode that is used is `verify-full`

#### Scenario: An explicit mode wins

- **GIVEN** a server without TLS reached by its container address, which is not `localhost`
- **WHEN** a source is registered with `sslmode` `disable`
- **THEN** the status is `201`; and with `sslmode` omitted the same request is `422` with `reason` `ssl_unsupported`; and `sslmode` `disable` to `localhost` and `verify-full` to `localhost` are both accepted

#### Scenario: The vocabulary

- **WHEN** `sslmode` is `"require"`, `"prefer"`, `"verify-ca"`, `"allow"` and `"VERIFY-FULL"` in the field form, and `?sslmode=require` in the URL form
- **THEN** each is `400` (at `/sslmode` or at `/url`) with the sentence above, and `disable`, `no-verify` and `verify-full` are accepted

#### Scenario: The URL form gets the same default

- **WHEN** `postgres://u:pw@db.example.com/x` and `postgres://u:pw@localhost/x` and `postgres://u:pw@[::1]:5432/x?application_name=a` are registered with no `sslmode`
- **THEN** the stored URLs carry `sslmode=verify-full`, `sslmode=disable` and `sslmode=disable` (read back by the adapter's parser in a unit test of the resolver)

#### Scenario: A URL that names the mode

- **WHEN** `postgres://u:pw@db.example.com/x?sslmode=no-verify` is registered
- **THEN** the stored URL carries `sslmode=no-verify` only once

### Requirement: A CA certificate for the server

`caCertificate` (optional in both forms of `POST /api/v1/sources` and in `POST /api/v1/sources/test`) SHALL be a string of at most 524288 characters (512 KiB, counted on the value as sent, before it is normalised) that holds one to 256 PEM certificates and nothing else: blocks that start with `-----BEGIN CERTIFICATE-----` and end with `-----END CERTIFICATE-----` around base64 lines, separated by whitespace, with `\n` or `\r\n` line ends, each of which SHALL be read as an X.509 certificate by `crypto.X509Certificate`. Any other content (text before, between or after the blocks, another PEM label such as a private key, a certificate request or `TRUSTED CERTIFICATE`) SHALL be refused. The refusals SHALL be `400` `invalid_request` at `/caCertificate` with these fixed sentences, none of which contains any part of the value: "The CA certificate must be one or more PEM certificates (-----BEGIN CERTIFICATE-----) and nothing else.", "The CA certificate is larger than 512 KB.", "Send at most 256 certificates.", "One of the certificates could not be read." and, when `sslmode` is `disable` or `no-verify`, "A CA certificate is used only with Verify full." The accepted value SHALL be normalised (each certificate as the PEM that the parser prints, joined by one `\n`, with a final `\n`) before it is stored and used. The certificates SHALL be the only authorities the service trusts for that source (the driver's `ssl.ca`, as `sslrootcert` is for `psql`); a certificate that is the server's own self-signed certificate is accepted for this purpose. The value SHALL be stored encrypted ("A source stores its CA certificate"), SHALL never be returned (a source says only `hasCaCertificate`), and SHALL NOT be logged, put in an audit entry, a metric label, an error or an issue message. A path to a certificate file SHALL NOT be accepted anywhere: the PEM is sent as text. The checks SHALL run in this order: type and size (at most 524288 characters), the PEM structure, the count (at most 256), then the reading of each certificate; a value of exactly 524288 characters and one of exactly 256 certificates SHALL be accepted when they are otherwise valid. The JSON body limit of these routes (1 MiB, unchanged) is larger than the largest value with its JSON escapes, so a value at the cap is a `400` or a `201`, never a `413`; a body over 1 MiB is `413` `payload_too_large`, as on every JSON route.

#### Scenario: Valid values

- **WHEN** a source is registered with `caCertificate` that holds one PEM certificate, with the same certificate with `\r\n` line ends and a blank line after it, and with a bundle of 3 certificates
- **THEN** each is `201` and `hasCaCertificate` is `true`

#### Scenario: A bundle the size of the AWS RDS global bundle

- **WHEN** a source is registered with a bundle of 100 certificates of about 2 KB each (about 200 KB), and one of exactly 256 certificates, and one of 256 certificates and exactly 524288 characters in all
- **THEN** each is `201` with `hasCaCertificate` `true`, the stored value opens and holds all the certificates, a connection that verifies against one of them succeeds

#### Scenario: The boundaries

- **WHEN** `caCertificate` holds 257 certificates, and when it is valid but 524289 characters long
- **THEN** the first is `400` at `/caCertificate` with "Send at most 256 certificates." and the second is `400` with "The CA certificate is larger than 512 KB.", and no source was stored

#### Scenario: The body limit

- **WHEN** a request body of 1048577 bytes is sent to `POST /api/v1/sources`, and one with a `caCertificate` of 524288 characters
- **THEN** the first is `413` `payload_too_large` and the second is not (it is `201` or the `400` of the value, never `413`)

#### Scenario: Invalid values

- **WHEN** `caCertificate` is a PEM private key, a certificate with a line of text before it, `-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----`, `""` and `5`
- **THEN** each is `400` at `/caCertificate` with the sentence for its case (the empty string and the number with the first one) and no source was stored

#### Scenario: With a mode that does not verify

- **WHEN** a valid `caCertificate` is sent with `sslmode` `no-verify`, and with `disable`
- **THEN** both are `400` at `/caCertificate` with "A CA certificate is used only with Verify full."

#### Scenario: Nothing of it is echoed

- **WHEN** a request with a private key as `caCertificate` fails, and the response and the log output are searched for a line of the key
- **THEN** none contains it

#### Scenario: A path is not a certificate

- **WHEN** `caCertificate` is `/etc/ssl/certs/ca-certificates.crt`
- **THEN** the answer is `400` at `/caCertificate`

### Requirement: A source stores its CA certificate

`sources` SHALL have a nullable text column `ca_ciphertext` (a new migration, `00NN_source_ca.sql`, where `NN` is the next free number) that holds the normalised CA certificate of the source sealed as `secrets` says, and `NULL` for a source without one and for every `csv` source; a migration without an upgrade fixture generation made before it SHALL fail the test of `upgrade-test`. The source view of a `postgres` source SHALL carry `hasCaCertificate`, a boolean that is `true` when the column is not `NULL`, in every route that returns a source; a `csv` source SHALL NOT carry it. No route SHALL return the certificate or any part of it. Deleting a source deletes the column with its row.

#### Scenario: The view

- **GIVEN** a source registered with a `caCertificate` and one without
- **WHEN** `GET /api/v1/sources` is read
- **THEN** the first has `hasCaCertificate` `true`, the second `false`, a `csv` source has no such key, and no response contains a line of the certificate

#### Scenario: An old store

- **GIVEN** the upgrade fixture made before the migration, with a source row
- **WHEN** `paneloom migrate` runs and `GET /api/v1/sources` is read
- **THEN** the source has `hasCaCertificate` `false` and its schema is still read with the stored URL

### Requirement: The URL form is checked

The URL of the URL form of `POST /api/v1/sources` SHALL be refused with `400` `invalid_request` at `/url` (a fixed sentence, never the URL) when: its scheme is not `postgres:` or `postgresql:`; its host, percent-decoded, is empty, starts with `/` (a Unix socket) or does not satisfy the host rule of "Connection details as separate fields" (`postgres://u:p@%2Ftmp/db` is a socket, and so is any host that decodes to a path); its user or its password, percent-decoded, is empty ("The URL must include a user and a password."); its query holds any of `host`, `hostaddr`, `sslrootcert`, `sslcert`, `sslkey` or `sslcrl` ("The URL cannot name a host or certificate files in its query. Send a CA certificate as caCertificate."); its `sslmode` is not one of the values of "The SSL mode of a connection", or it holds more than one `sslmode` parameter ("The URL has more than one sslmode.": a reader that took the last one instead of the first would flip the mode); it holds a `#` anywhere ("The URL cannot have a # fragment."); or a percent escape in its user, password, host or database is not valid (a `%` not followed by two hex digits: "The URL has a character code that is not valid."). Any other query parameter is ignored by the adapter, as it was. (A literal `#` in a password is sent as `%23`.) The checks SHALL run before any connection is made, and the sentences SHALL contain no part of the URL. A service SHALL NOT use `PGUSER`, `PGPASSWORD`, `PGHOST`, `PGPORT`, `PGDATABASE`, `PGSSLMODE`, any other `PG*` variable, the operating system user or a `.pgpass` file for a source connection (see `postgres-adapter`).

#### Scenario: No password

- **WHEN** a URL has no password (`postgres://u@h/db`), an empty one (`postgres://u:@h/db`) and no user (`postgres://:p@h/db`)
- **THEN** each is `400` at `/url` with "The URL must include a user and a password." and no connection was made

#### Scenario: No password, with the service's own credential set

- **GIVEN** a service started with `PGPASSWORD`, `PGUSER` and `PGHOST` in its environment, and a fake server that records the password it is sent
- **WHEN** `postgres://u@127.0.0.1:<port>/db` is registered, and a stored source whose URL has no password is read
- **THEN** the registration is `400`, and the stored source's connection sends an empty password, never the environment's

#### Scenario: A socket

- **WHEN** the URLs `postgres://u:p@%2Fvar%2Frun%2Fpostgresql/db`, `postgres://u:p@h/db?host=/var/run/postgresql` and `postgres://u:p@/db` are registered
- **THEN** each is `400` at `/url` and no connection was made

#### Scenario: File parameters

- **WHEN** `postgres://u:p@h/db?sslrootcert=/etc/passwd`, `?sslcert=/x`, `?sslkey=/x` and `?host=h2` are registered
- **THEN** each is `400` at `/url` and no file was read

#### Scenario: The host rule applies to a URL

- **WHEN** `postgres://u:p@db.exämple.com/x` and `postgres://u:p@h..x/db` are registered
- **THEN** both are `400` at `/url`

#### Scenario: A fragment cannot hide the mode

- **WHEN** `postgres://u:pw@db.example.com/x#a` and `postgres://u:pw@db.example.com/x?sslmode=disable#a` are registered
- **THEN** both are `400` at `/url` with "The URL cannot have a # fragment." and no connection was made (so a resolved `verify-full` can never be appended into a fragment and read back as no mode)

#### Scenario: The mode is read back

- **GIVEN** a URL that the service completes with the resolved mode
- **WHEN** the completed URL is read by the adapter's parser in a unit test of the resolver, for `postgres://u:pw@db.example.com/x`, `postgres://u:pw@[::1]:5432/x?application_name=a` and `postgres://u:pw@db.example.com/x?` (a query that is empty)
- **THEN** the parser finds exactly the resolved mode in each, and a stub parser that finds none makes the registration `400` at `/url`

#### Scenario: Two modes

- **WHEN** `postgres://u:pw@db.example.com/x?sslmode=verify-full&sslmode=disable` and `?sslmode=disable&sslmode=disable` are registered
- **THEN** both are `400` at `/url` with "The URL has more than one sslmode."

#### Scenario: A bad percent escape

- **WHEN** URLs are registered whose password holds `%zz`, whose user ends in a lone `%`, whose database ends in a lone `%`, and whose host holds `%zz`
- **THEN** each is `400` at `/url` with "The URL has a character code that is not valid.", never `500`, and no connection was made

#### Scenario: A URL that is accepted

- **WHEN** `postgres://u:pw@db.example.com:5433/x?sslmode=verify-full&application_name=a` is registered against a server that accepts it
- **THEN** the status is `201`

### Requirement: The schema route does not return relations

`GET /api/v1/sources/:id/schema` (a viewer may call it) SHALL introspect without `relations: true` and SHALL return exactly the keys it returned before this change; the answer SHALL NOT contain `relations`, a constraint name, a key column, or an index fact, for any role and any query parameter. The relation graph SHALL NOT be returned by any other route; it is used inside the service by the validator, the compiler and the prompt builder only.

#### Scenario: A viewer's schema answer

- **GIVEN** a source with foreign keys and a viewer's credential
- **WHEN** the schema route is called without `samples` (a viewer with `samples` above 0 is `403`, as `sources-api` says)
- **THEN** the body's keys are `namespace`, `tables`, `truncated`, and no string in it is a constraint name

#### Scenario: An editor and an admin

- **WHEN** the same call is made as an editor and as an admin
- **THEN** the answer has the same keys

#### Scenario: Cost

- **WHEN** the route is called
- **THEN** no `pg_constraint` or `pg_index` statement reaches the source

### Requirement: Register a MySQL or MariaDB source

`POST /api/v1/sources` with `type: "mysql"` SHALL register a MySQL or MariaDB source. The body SHALL have `name`, `key?` and `currency?` as for a PostgreSQL source (the key derived from the name when absent, `409 source_key_taken` for a key that is sent and taken), `caCertificate?`, and the connection in exactly one of two forms (both is `400`, neither is `400`): the fields `host`, `database`, `user`, `password` (required) with `port?` (1 to 65535, default 3306) and `sslmode?`; or `url`, a `mysql://` URL. `schema` SHALL NOT be accepted for this type (`400` at `/schema`, "A MySQL or MariaDB source has no schema: the database is its schema."): the database is the schema and a source reads one database. The field limits are: `host` a name or an address without a scheme, port, path or query; `database` 1 to 64 characters; `user` 1 to 80 characters; `password` 1 to 1024 characters with no NUL; none with a control character; `database` without any of `/ ? # ; : @ & = + $ ,` and not `.` or `..`.

`sslmode` is `verify-full`, `no-verify` or `disable`, with the meaning, the default (`verify-full`, except `disable` for `localhost`, `127.0.0.1` and `::1`, and `verify-full` whenever a CA certificate is sent) and the CA certificate rules of the PostgreSQL source; `require`, `prefer`, `verify-ca` and `allow` are `400`. The resolved value is written into the stored URL. The URL form is refused (`400` at `/url`, fixed sentences) with a scheme other than `mysql` (`mariadb://` too), no user or no password, no database path, a socket host, a `#`, a percent escape that does not decode, an `sslmode` outside the three or more than one, and **any other query parameter** (the adapter reads only `sslmode`).

The server SHALL connect through the `mysql` adapter, introspect once to prove the connection and the database, detect the flavor (`mysql` or `mariadb`), check the account (`source_role_writable` and the `role_can_create` warning as in `mysql-read-only`), and store the source with its URL and CA certificate sealed exactly as for a PostgreSQL source (AES-256-GCM, additional data `<id>` and `<id>:ca`; never returned, never logged). The `201` answer and `GET /api/v1/sources` and `GET /api/v1/sources/{id}` SHALL show `type: "mysql"`, `flavor`, `hasCaCertificate` and, when the role can create, `warnings`. A failure to connect SHALL be `422 source_unreachable` with `reason` from the list of ten (the nine of the PostgreSQL source and `auth_unsupported`) and, for `auth_unsupported` when the driver named the plugin, `plugin` (a string that matches `^[A-Za-z][A-Za-z0-9_]{0,63}$`); nothing else of the connection is in an answer or a log line, and the log line of a test holds the reason and not the plugin.

#### Scenario: Register with fields

- **WHEN** `POST /api/v1/sources` is sent with `{ name: "Shop", type: "mysql", host, database, user, password }` for each CI server
- **THEN** the status is `201`, the body has `type` `"mysql"`, `key` `"shop"`, `flavor` `"mysql"` or `"mariadb"` as the server is, `hasCaCertificate` `false`, no `warnings`, and no field of the connection, and `GET /api/v1/sources` lists it

#### Scenario: Register with the URL form

- **WHEN** `{ name: "Shop", type: "mysql", url: "mysql://r:pw@host:3306/shop?sslmode=disable" }` is sent
- **THEN** the status is `201`; and with `url` and `host` together, or neither, `400` with issue paths

#### Scenario: Refusals

- **WHEN** the body has `schema: "shop"`; `url: "mariadb://..."`; `url: "postgres://..."`; a URL with no database path; a URL with `?flags=%2BLOCAL_FILES`, `?ssl=1`, `?socketPath=%2Ftmp%2Fm`, `?multipleStatements=true`, `?host=other`, `?database=other`, `?charset=latin1` or `?sslmode=require`; a `database` of 65 characters; a `user` of 81 characters; a `port` of `0` or `65536`
- **THEN** each response is `400` `invalid_request` with the path of the first problem, a fixed sentence that holds no value, and no source was stored

#### Scenario: The SSL mode

- **WHEN** a source is registered with no `sslmode` for the host `db.example.com`, for `localhost` and with a CA certificate
- **THEN** the stored mode (read from the sealed URL by the test hook) is `verify-full`, `disable` and `verify-full`; and a CA certificate with `sslmode` `disable` or `no-verify` is `400` at `/caCertificate`

#### Scenario: Unreachable, with the reason

- **WHEN** the password is wrong, the database does not exist (for an account that may see the name; one without a privilege on it is `auth_failed`), the port is closed, the host is `nonexistent.invalid`, TLS is requested from a server with TLS off, and the certificate is self-signed under `verify-full`
- **THEN** each response is `422` `source_unreachable` with `reason` `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `ssl_unsupported` and `certificate_untrusted`, and no response or log line contains the password, the user, the host or the URL

#### Scenario: An authentication plugin that is not supported

- **GIVEN** a server (MariaDB with an `ed25519` account, or a stand-in that answers the handshake with an auth switch to an unknown plugin `x_plugin`)
- **WHEN** `POST /api/v1/sources` and `POST /api/v1/sources/test` are sent with that account
- **THEN** both are `422` `source_unreachable` with `reason` `auth_unsupported` and `plugin` `x_plugin` (or the plugin the driver names), nothing is stored, and the answer holds no host, user, database, password or other driver text; for an error with no plugin name `plugin` is absent

#### Scenario: A role that can change data

- **WHEN** the account has `INSERT` on the database
- **THEN** the status is `422` `source_role_writable`, "This database user can change data. Use a read-only role.", and nothing is stored; a role that can only create gives `201` with `warnings: [{ "code": "role_can_create", "schema": "<database>" }]`, shown again by `GET /api/v1/sources`

#### Scenario: Stored sealed

- **WHEN** the stored row of a registered source is read
- **THEN** `config_ciphertext` starts with `v1.`, `ca_ciphertext` is `null` or starts with `v1.`, `type` is `mysql`, `flavor` is set, `pg_schema` is the database, and a ciphertext moved to another row or to the other column does not decrypt

#### Scenario: The derived key

- **WHEN** two sources named `Shop` are registered, one PostgreSQL and one MySQL
- **THEN** their keys are `shop` and `shop_2`

### Requirement: Test a MySQL or MariaDB connection

`POST /api/v1/sources/test` with `type: "mysql"` SHALL try a MySQL or MariaDB connection and store nothing, with the field form only (`url`, `name`, `key`, `currency` and `schema` are `400`), the same `host`, `port?`, `database`, `user`, `password`, `sslmode?` and `caCertificate?` rules as registration, the same answers (`200 { ok: true, tables, truncated? }`, `422 source_unreachable` with `reason`, `422 source_role_writable`), the same 20 second deadline, the same limits (`RATE_LIMIT_SOURCE_TEST`, `RATE_LIMIT_SOURCE_TEST_GLOBAL`) and the same one `info` log line with no connection detail. A body with no `type` SHALL keep meaning `postgres`. The `type` of a test SHALL be one of `postgres` and `mysql`.

#### Scenario: The reasons of a test

- **WHEN** the route is called for a wrong password, a missing database (for an account that may see the name; one without a privilege on it is `auth_failed`), a closed port, an unknown host, TLS against a server with TLS off, a self-signed certificate, `require_secure_transport` (MySQL) and an account with an unsupported plugin
- **THEN** the `422` bodies carry `auth_failed`, `database_missing`, `host_unreachable`, `host_unreachable`, `ssl_unsupported`, `certificate_untrusted`, `ssl_required` and `auth_unsupported` with its `plugin`, and `OpenAPI` lists the ten values and the optional `plugin`

#### Scenario: A test

- **WHEN** the route is called for each CI server with the right fields
- **THEN** the answer is `200 { ok: true, tables: <the number of tables and views the account can read in the database> }`, and `sources` and `audit` have the same row counts before and after

#### Scenario: No type means PostgreSQL

- **WHEN** the body has the fields of a PostgreSQL source and no `type`
- **THEN** it is handled as before this change

#### Scenario: The same limits

- **WHEN** 21 tests are sent in a minute, half for each type
- **THEN** the 21st is `429` with `retry-after`, and `RATE_LIMIT_SOURCE_TEST=0` turns the per-actor limit off for both

#### Scenario: A stalled server

- **GIVEN** a TCP listener that completes the MySQL handshake and never answers
- **WHEN** the route is called
- **THEN** the answer is `422` with `reason` `other` within 21 seconds and no connection stays open

### Requirement: A source is read through the adapter of its type

The backend SHALL choose the adapter of a source by its `type` from the adapter registry for every read of the source: the schema, the suggestions, widget runs and their extra aggregates, "Copy for AI", validation of a dashboard against the live schema and the check of the account. A `csv` source SHALL use the PostgreSQL adapter, as today. `SourcePools` SHALL keep one pool per source, found by the id, whatever the type; a pool opened for a source SHALL be replaced when `type`, the sealed URL, the CA certificate, the schema or the dataset change. Nothing outside `packages/data` SHALL cast a connection to a driver-specific class: the account check and the test route SHALL call `describeSession()` through the adapter. The run response, the audit entry and the Query tab SHALL carry the SQL and parameters of the dialect that ran.

#### Scenario: A run on each type

- **GIVEN** the same dashboard (the `crm` example widget) over a PostgreSQL source and a MySQL source with the same data
- **WHEN** `POST /api/v1/dashboards/{id}/widgets/{widgetId}/run` is called for both
- **THEN** both answers have the same `columns`, `rows` and `rowCount`; `sql` has double quotes and `$1` for PostgreSQL and backticks and `?` for MySQL; and `displaySql` is laid out one clause per line for both

#### Scenario: A dashboard filter

- **WHEN** a `select`, a `multiselect` and a `date_range` filter are applied to a widget of a MySQL source
- **THEN** the rows are those the PostgreSQL source gives, the `comparison` and `dataBounds` extras are returned, and the filter's value list is read with the `distinct` and `extraRow` options

#### Scenario: Copy for AI

- **WHEN** "Copy for AI" is built for a widget of a MySQL source
- **THEN** the SQL has the parameters filled in as MySQL literals, the text holds no row and no sample value, and the schema lines list the database's tables without the hidden columns

#### Scenario: The pool

- **WHEN** ten widget runs go to one MySQL source
- **THEN** at most `SOURCE_POOL_SIZE` sessions are open at once on the server (counted from `SHOW PROCESSLIST` by an admin session), and after the source is deleted, changed or idle for 5 minutes none remain

#### Scenario: The model sees no dialect

- **WHEN** the prompt for a generation over a MySQL source and over a PostgreSQL source with the same schema is built
- **THEN** the two prompts are equal, character for character, except the source key

### Requirement: The sources table holds the new type and the flavor

A migration SHALL widen the `type` check of `sources` to `postgres`, `mysql` and `csv` and add `flavor` (nullable text, `mysql` or `mariadb`, null for the other types). It SHALL not change a stored row. An existing database upgraded to this version SHALL keep every PostgreSQL and CSV source readable and unchanged.

#### Scenario: Upgrade

- **GIVEN** a database at the previous schema version with a PostgreSQL source and a CSV source
- **WHEN** the migration runs
- **THEN** both sources are listed as before, `flavor` is `null` for both, and a MySQL source can be inserted

### Requirement: The source view says when the cost guard cannot check a source

When the deployment's cost guard is on (`QUERY_MAX_COST` or `QUERY_MAX_ESTIMATED_ROWS` is not `0`, see `query-cost-guard`) and the adapter of a source cannot estimate its queries, the source view in `POST /api/v1/sources`, `GET /api/v1/sources` and `GET /api/v1/sources/{id}` SHALL carry `capabilities: { "estimate": false }`. In every other case, including a source whose adapter can estimate and a deployment whose guard is off, `capabilities` SHALL be absent. The adapter of the type, given the stored flavor, SHALL say whether it can estimate: PostgreSQL and CSV sources can; every `mysql` source cannot until task group 5 of this change is implemented; a MariaDB source cannot if the spike of task 2.1 chose the fallback. The view SHALL carry nothing else about the plan or the server.

#### Scenario: A source the guard cannot check

- **GIVEN** `QUERY_MAX_COST` `1000000` and a MySQL source before group 5
- **WHEN** `GET /api/v1/sources` is called
- **THEN** the source has `capabilities: { "estimate": false }` and the PostgreSQL source has no `capabilities`

#### Scenario: The guard is off

- **GIVEN** `QUERY_MAX_COST` `0` and `QUERY_MAX_ESTIMATED_ROWS` `0`
- **WHEN** `GET /api/v1/sources` is called
- **THEN** no source has `capabilities`

#### Scenario: After group 5

- **WHEN** the guard is on and the MySQL source has an `estimate`
- **THEN** it has no `capabilities`, and a MariaDB source has none unless the fallback was chosen

### Requirement: Settings show the hidden columns to an admin only

This requirement extends "Settings". `GET /api/v1/settings` and the answer of `PUT /api/v1/settings` SHALL hold `redactColumns` only when the caller's role is `admin`. For an `editor` or a `viewer`, whether a person, a group-mapped user or an API token with that role, the key SHALL be absent (not an empty list); the rest of the body (`includeSamples`, `categoryValues`, `model`, and `jobs` by its own rule) SHALL be as for an admin. Every role SHALL get `redactColumnsCount`, an integer: the number of entries of the stored list (`*.email` is one entry; the names hidden by the built-in pattern are not counted), so that Settings can show "Hidden columns · N columns" to everyone without giving names to non-admins. `PUT /api/v1/settings` stays `admin` only with the same body. The columns in `redactColumns` SHALL stay hidden for every role exactly as before: this changes what `/settings` reveals, not what is hidden.

#### Scenario: An admin reads the list

- **GIVEN** `redactColumns` is `["name"]`
- **WHEN** an admin calls `GET /api/v1/settings`
- **THEN** the body has `redactColumns` `["name"]` and `redactColumnsCount` `1`

#### Scenario: An editor and a viewer token

- **GIVEN** `redactColumns` is `["name"]`
- **WHEN** an API token with the role `editor`, and one with the role `viewer`, call `GET /api/v1/settings`
- **THEN** each answer is `200` without the key `redactColumns` and without the text `name`, with `redactColumnsCount` `1`, and the other keys are those of the admin's answer (the editor's with `jobs`, the viewer's without)

#### Scenario: The PUT answer

- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: false, redactColumns: ["name", "leads.stage"] }`, and an editor and a viewer send a valid `PUT`
- **THEN** the admin's `200` answer has `redactColumns` `["name", "leads.stage"]` and `redactColumnsCount` `2`; the editor's and the viewer's answers are `403` `forbidden` and the settings are unchanged

#### Scenario: Still hidden

- **GIVEN** `name` is in `redactColumns`
- **WHEN** a viewer reads the schema of a source with `leads.name`
- **THEN** `leads.name` is not shown as a plain column, as before

### Requirement: A source lists how many dashboards use it

Every source of `GET /api/v1/sources` SHALL carry `dashboardCount`, an integer: the number of dashboards whose `source_id` is the source's, `0` for none. It SHALL be computed for the whole list by one `GROUP BY source_id` query (not one query per source) and SHALL NOT be limited by the page size of `GET /api/v1/dashboards`. Every dashboard is visible to every actor, so the count has no per-actor filter. `GET /api/v1/sources/{id}` and the other answers that return a source SHALL NOT carry it.

#### Scenario: More than 200 dashboards

- **GIVEN** a source with 201 dashboards and another with none
- **WHEN** `GET /api/v1/sources` is called
- **THEN** the first has `dashboardCount: 201` and the second `dashboardCount: 0`

### Requirement: Sources routes follow the access of the caller

This requirement extends the living `sources-api`. `GET /sources` SHALL list only the sources the caller has `use` on or that are `open` (an `admin` sees all), with `dashboardCount` over visible dashboards; `GET /sources/{id}`, `/schema`, `/suggestions` SHALL need `use` and answer `404` `source_not_found` without it. `GET /sources/{id}` SHALL carry `access: { mode, level }` with level `use` or `admin`. `PATCH` and `DELETE /sources/{id}` stay `admin`. Deleting a source SHALL delete its grants with it and SHALL count and confirm dashboards exactly as today (an admin sees all). When any dashboard of the source is hidden from the caller, `DELETE` SHALL answer a bare `409` `source_in_use` with no list and no count, with or without `dashboards=<N>`, and delete nothing: the caller cannot confirm what they cannot see, and the delete cascades to hidden dashboards. `GET`, `POST /sources/{id}/grants`, `DELETE /sources/{id}/grants/{grantId}` and `PATCH /sources/{id}/access` SHALL be `admin`; a source grant has level `use` only. `PATCH /sources/{id}/access` SHALL follow "A restricted source is not exposed through a dashboard" of `resource-access` (`409` `dashboards_open` unless `restrictDashboards` is true). `GET /sources` stays one unpaged list. A source connected after the migration SHALL be `open` unless `RESOURCE_ACCESS_DEFAULT=restricted`. Nothing in this requirement adds a way to write to a data source, and `GET /sources/{id}/schema?samples=n` keeps its `editor` minimum and the Settings switch.

#### Scenario: A restricted source in the list

- **GIVEN** an editor with no grant on a restricted source that has 3 dashboards, 1 of them visible to the editor through its own grant
- **WHEN** the editor lists sources and calls `GET /sources/{id}`
- **THEN** the source is absent from the list and the call is `404` `source_not_found`

#### Scenario: Source deletion

- **WHEN** an admin deletes a source that has grants and dashboards, confirming the number of dashboards shown
- **THEN** the source, its dashboards and its grants are gone and the audit has the `delete` entries of today

#### Scenario: Only use exists on a source

- **WHEN** `POST /sources/{id}/grants` has `level` `edit`
- **THEN** the answer is `400`

#### Scenario: A hidden dashboard on the source

- **GIVEN** a source with 3 dashboards, 1 of them hidden from the caller
- **WHEN** the caller calls `DELETE /sources/{id}?dashboards=2`
- **THEN** the answer is `409` `source_in_use` with no `dashboards` list and no count, and nothing is deleted

### Requirement: Settings tell the job screens what the server can send

This requirement extends "Settings". The existing body of `GET /api/v1/settings` and `PUT /api/v1/settings` (`includeSamples`, `redactColumns`, `categoryValues`, `model`) SHALL stay as it is. For an `editor` or an `admin`, both answers SHALL also hold the **new** read-only object `jobs`:

- `email`: `{ available, allowedDomains }`. `available` is true when SMTP is configured. `allowedDomains` is `SMTP_ALLOWED_DOMAINS` as configured; an empty list means any domain.
- `webhooks`: `{ available, allowedHosts }`. `available` is true when `WEBHOOK_ALLOWED_HOSTS` is not empty. `allowedHosts` lists each allowed host as `host`, or `host:port` when the port is not 443, in the configured order.
- `minPeriodMinutes`: `JOBS_MIN_PERIOD`.

The block goes by the caller's role, so `GET` and `PUT` SHALL both build the body with the request's actor (today `settingsBody` takes none). `PUT /settings` needs `admin` (the role table), so its answer always carries `jobs`. For a `viewer`, whether a person, a group-mapped user or an API token with the viewer role, the answer SHALL NOT hold `jobs`. `jobs` SHALL NOT be accepted by `PUT` (an unknown key is `400` as today). It SHALL NOT hold the SMTP host, port, user, password or sender, nor any webhook URL or secret. No endpoint is added: `GET /settings` is the existing response that describes the server's configuration.

#### Scenario: An editor reads what can be sent

- **GIVEN** SMTP configured with `SMTP_ALLOWED_DOMAINS=example.test`, `WEBHOOK_ALLOWED_HOSTS=hooks.example.test,alerts.example.test:8443` and `JOBS_MIN_PERIOD=5`
- **WHEN** an editor calls `GET /api/v1/settings`
- **THEN** the body has `jobs { email { available: true, allowedDomains: ["example.test"] }, webhooks { available: true, allowedHosts: ["hooks.example.test", "alerts.example.test:8443"] }, minPeriodMinutes: 5 }` and no SMTP host or credential

#### Scenario: A viewer token

- **GIVEN** an API token minted with the role `viewer`
- **WHEN** it calls `GET /api/v1/settings`
- **THEN** the body is the existing one without `jobs`

#### Scenario: jobs cannot be written

- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: false, redactColumns: [], jobs: { minPeriodMinutes: 1 } }`
- **THEN** the answer is `400` `invalid_request` with an issue at `/jobs`, and the settings and `minPeriodMinutes` are unchanged

#### Scenario: The PUT answer

- **WHEN** an admin sends a valid `PUT /api/v1/settings`, and an editor sends the same
- **THEN** the admin's `200` body carries `jobs`, and the editor's answer is `403` `forbidden`, so only an admin ever receives a `PUT` answer with `jobs`

#### Scenario: Nothing configured

- **GIVEN** no SMTP and no allowed webhook hosts
- **WHEN** an admin calls `GET /api/v1/settings`
- **THEN** `jobs.email.available` and `jobs.webhooks.available` are false and both lists are empty

### Requirement: The settings PUT keeps the stored hidden columns when the field is omitted

`PUT /api/v1/settings` SHALL accept a body without `redactColumns`: the stored list stays as it is (a present value, valid or not, is handled as before). The privacy switches of Settings send no `redactColumns`, so that a Settings tab opened before a column was hidden in View data cannot put an older list back; "Hide from model" in View data and any editor of the list send the whole list.

#### Scenario: A switch with a stale tab

- **GIVEN** `redactColumns` `["name", "leads.stage"]` stored
- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: true }`
- **THEN** the answer is `200` with `includeSamples` `true`, `redactColumns` `["name", "leads.stage"]` and `redactColumnsCount` `2`

### Requirement: The dashboard list carries the creation time

`GET /api/v1/dashboards` SHALL give each dashboard `createdAt` (ISO 8601), so that Activity can tell dashboards with the same title apart.

#### Scenario: createdAt

- **WHEN** `GET /api/v1/dashboards` is sent
- **THEN** every dashboard has `createdAt` as an ISO 8601 string

### Requirement: Schema read failures

Every path that reads the schema of a stored source (the schema route with and without `variants`, the prompt of `generate`, `edit` and chat, the run of a widget, the check of a dashboard on save and the scheduled runs) SHALL map a failure of the read by the code of the data error, and the same way everywhere:

| Code of the data error | Answer |
| --- | --- |
| `connection_failed`, `connection_closed` | `502` `source_unreachable`, "The data source could not be reached." (unchanged) |
| `timeout` | `504` `query_timeout`, "The query took too long." |
| `cancelled` | not mapped by the read: the data error passes up unchanged, and the run of a widget answers it as it does for its own query (nothing is answered, the client has gone) |
| any other code (`permission_denied`, `execution_failed`, `unsupported_capability` and the rest) | `502` `source_error`, "The data source returned an error." |

The message of `source_error` SHALL be that fixed text: the text of the driver, SQL, names and values never reach the answer. A read that is mapped (every row but `cancelled`) SHALL write one `warn` log line with the data error code and the source id, and no driver text, SQL or values. The registration of a source and `POST /api/v1/sources/test` are not changed: they keep `422` `source_unreachable` with the `reason` for every failure of their read, whatever the code. The run of a widget by a person SHALL record the audit status `timeout` for `query_timeout` and `rejected` for `source_error` (no `reason`). A failed fire of a job SHALL take the error class `query_timeout` for `query_timeout` and `internal` for `source_error`; `source_error` is not transient, so it is not retried in the slot.

#### Scenario: A connection failure is still unreachable

- **GIVEN** the database of the source stopped
- **WHEN** the schema is read by the schema route, by a widget run and by a generation
- **THEN** each answers `502` `source_unreachable`

#### Scenario: Timeout in a widget run

- **GIVEN** a catalog query that hits the time limit during the schema read of a widget run
- **WHEN** the widget is run
- **THEN** the answer is `504` `query_timeout`, the audit row has status `timeout`, and a scheduled fire of the same widget records the error class `query_timeout` and is retried in its slot

#### Scenario: Other failure in a generation

- **GIVEN** a source whose catalog read fails with `permission_denied`
- **WHEN** `POST /api/v1/generate` is sent for it
- **THEN** the answer is `502` `source_error`, no model is called and no text of the driver is in the answer or the log

#### Scenario: A scheduled fire does not retry a source error

- **GIVEN** a source whose catalog read fails with `execution_failed`
- **WHEN** a scheduled fire runs its widget
- **THEN** the run ends with the error class `internal` after one attempt

#### Scenario: Registration keeps its answer

- **WHEN** a source is registered or tested and its catalog read fails with `permission_denied`
- **THEN** the answer is `422` `source_unreachable` with a `reason`, as before

#### Scenario: The log line

- **WHEN** a schema read fails with `timeout`
- **THEN** one `warn` line has the code `timeout` and the source id, and no SQL, value or text of the driver

### Requirement: A source can be renamed

`PATCH /api/v1/sources/:id` SHALL accept `name` (issue #1080) with the rule of `name` on `POST /api/v1/sources`: a string of 1 to 80 characters without control characters. The name SHALL be stored as sent, as the create routes store it (the client trims what the person typed). A request with `name`, with `currency` or with both is valid; a body with neither is `400` `invalid_request`, an invalid `name` is `400` at `/name`, and the source is unchanged. The answer is the updated source view.

#### Scenario: A rename

- **GIVEN** a source "sales_Q3" with the key `sales_q3`
- **WHEN** an admin patches it with `{ name: "Sales Q4" }`
- **THEN** the answer is `200` with `name` "Sales Q4" and `key` `sales_q3`, `GET /sources` shows "Sales Q4", and the dashboards of the source still open with their old `query.source`

#### Scenario: Name and currency together

- **WHEN** an admin patches a source with `{ name: "Orders", currency: "EUR" }`
- **THEN** both change and the answer is `200`

#### Scenario: An invalid name

- **WHEN** the body has `name` "", 81 characters, a name with a newline, or a number
- **THEN** the answer is `400` `invalid_request` at `/name` and the stored name is unchanged

#### Scenario: Neither field

- **WHEN** the body is `{}`
- **THEN** the answer is `400` `invalid_request`

### Requirement: A rename touches the name only

Only `sources.name` SHALL change: the key, the dataset, the connection, the grants and every dashboard stay as they are, and no dashboard version is written. Nothing is written to a user data source; the rename is a write to the app's own store only. The route stays `admin` only and answers `404` `source_not_found` for an unknown id.

#### Scenario: Not an admin

- **WHEN** an editor patches `{ name: "Other" }`
- **THEN** the answer is `403` and the name is unchanged

#### Scenario: Unknown source

- **WHEN** an admin patches `{ name: "Other" }` on an unknown id
- **THEN** the answer is `404` `source_not_found`

### Requirement: Source names are not unique

A name that another source already has SHALL be accepted, with no `409`; the `key` tells sources apart. A `name` equal to the stored one SHALL answer `200` with the source, change nothing and write no audit entry.

#### Scenario: A name another source has

- **GIVEN** a source "Shop orders"
- **WHEN** an admin renames a second source to "Shop orders"
- **THEN** the answer is `200` and both sources are named "Shop orders" with different keys

#### Scenario: The same name

- **WHEN** an admin patches `{ name: "Shop orders" }` on a source already named "Shop orders"
- **THEN** the answer is `200`, no audit entry is written and nothing changes

### Requirement: The sign-out setting

This requirement extends "Settings". In `oidc` mode, `GET /api/v1/settings` and the answer of `PUT` SHALL hold `rpLogout` (boolean, `false` by default, also after an upgrade) and `rpLogoutAvailable` (true when discovery has an `end_session_endpoint`) for an `admin` only. `PUT` SHALL accept `rpLogout` as an optional boolean from an admin only: absent leaves it unchanged, another type is `400` `invalid_request`. In token mode neither key exists.

#### Scenario: Default

- **WHEN** an admin reads the settings of a fresh install in `oidc` mode
- **THEN** `rpLogout` is `false`

#### Scenario: Not an admin

- **WHEN** an editor reads the settings, or sends `rpLogout` in a `PUT`
- **THEN** the keys are absent, and the `PUT` is `403`

#### Scenario: Wrong type

- **WHEN** an admin sends `rpLogout: "yes"`
- **THEN** the answer is `400` `invalid_request` and nothing changes

### Requirement: The host of a source is vetted

A source connection (`POST /api/v1/sources/test`, `POST /api/v1/sources`, any route that changes it, and pool creation) SHALL be refused before any connection when the host, literal or resolved, has a metadata (`169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`), link-local, unspecified, multicast or reserved address. The answer SHALL be `422` `source_host_blocked`, one fixed message, no `reason`. Loopback, private and public hosts stay allowed.

#### Scenario: Metadata and link-local

- **WHEN** an admin tests hosts `169.254.169.254`, `[fd00:ec2::254]`, `169.254.1.1` and a name that resolves to `169.254.169.254`
- **THEN** each is `422` `source_host_blocked`, the same body, and no connection was made

#### Scenario: Private hosts stay allowed

- **WHEN** an admin tests `127.0.0.1`, `10.0.0.5` and `postgres` (resolving to `172.18.0.2`) with a working database behind
- **THEN** none is `source_host_blocked`

### Requirement: SOURCE_ALLOWED_NETWORKS narrows the hosts of sources

When `SOURCE_ALLOWED_NETWORKS` (a comma list of CIDR ranges or addresses) is set, a source host SHALL be accepted only when every address it resolves to lies in one entry, else `422` `source_host_blocked`. Unset means no narrowing. An entry that is not a CIDR or address, or that holds a metadata address, SHALL be a configuration error naming the variable.

#### Scenario: Narrowed

- **GIVEN** `SOURCE_ALLOWED_NETWORKS=10.1.0.0/16`
- **WHEN** an admin tests `10.1.2.3`, `10.2.0.1` and `203.0.113.5`
- **THEN** the first is not `source_host_blocked`; the others are

#### Scenario: Bad entry

- **WHEN** the service starts with `SOURCE_ALLOWED_NETWORKS=169.254.0.0/16`, and with `=ten`
- **THEN** both stop with a configuration error naming `SOURCE_ALLOWED_NETWORKS`

### Requirement: Settings show the model target to an admin only

`model.target` of `GET` and `PUT /api/v1/settings` SHALL be present for the `admin` role only. For `viewer` and `editor` the key SHALL be absent; `provider`, `location` and the other `model` keys SHALL not change. This replaces "target" in the answer shape of "Settings" for those roles.

#### Scenario: Viewer

- **GIVEN** `OLLAMA_HOST=http://ollama:11434`
- **WHEN** a viewer and an editor call `GET /api/v1/settings`
- **THEN** `model` has `location` `"remote"` or `"local"` and no `target`, and the text `ollama:11434` is nowhere in the body

#### Scenario: Admin

- **WHEN** an admin calls `GET /api/v1/settings` and `PUT /api/v1/settings`
- **THEN** `model.target` is `ollama:11434` in both
