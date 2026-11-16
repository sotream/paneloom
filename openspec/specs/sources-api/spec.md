# sources-api Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Register a PostgreSQL source

`POST /api/v1/sources` with a JSON body `{ key, name, type: "postgres", url, schema? }` SHALL validate the body (`key` matches `^[a-z][a-z0-9_]{0,31}$` and is unique among sources; `name` 1 to 80 characters without control characters; `url` a `postgres://` or `postgresql://` URL; `schema` optional, as the group 3 adapter accepts it, default `public`; no other key), connect through the `postgres` adapter of `@paneloom/data`, introspect once to prove the connection and the schema, store the source (the URL encrypted, see `secrets`), and answer `201` with the source view. Failure answers: `400` `invalid_request` (body invalid, with `issues`: `[{ path, message }]`), `409` `source_key_taken`, `422` `source_unreachable` (the adapter could not connect, authenticate or find the schema; the message is generic and SHALL NOT repeat the URL or the driver's message). The connection opened for the check SHALL be closed before the answer.

`GET /api/v1/sources` SHALL answer `200` `{ "sources": [source view...] }` ordered by `createdAt` then `id`; `GET /api/v1/sources/:id` the source view or `404` `source_not_found` (also for an id that is not a UUID).

#### Scenario: Register

- **WHEN** `POST /api/v1/sources` is sent with `CRM`
- **THEN** the status is `201`, the body has exactly the keys `id`, `key`, `name`, `type`, `createdAt` with `key` `"crm"` and `type` `"postgres"`, and `GET /api/v1/sources` lists exactly that source

#### Scenario: Invalid bodies

- **WHEN** `POST /api/v1/sources` is sent with a body that is not JSON, with `key` `"CRM"`, `name` `""`, `type` `"mysql"`, `url` `"http://x"`, an extra key `"x"`, and with no `url`
- **THEN** each response is `400` `invalid_request` and no source was stored

#### Scenario: Key taken

- **GIVEN** the source of the first scenario
- **WHEN** `CRM` is posted again
- **THEN** the status is `409` `source_key_taken`

#### Scenario: Unreachable

- **WHEN** `POST /api/v1/sources` is sent with a URL whose password is wrong, and with a URL whose port is closed, and with `schema` `"nope"`
- **THEN** each response is `422` `source_unreachable`, and no response or log line contains the password or the URL

#### Scenario: Not found

- **WHEN** `GET /api/v1/sources/00000000-0000-4000-8000-000000000000` and `GET /api/v1/sources/x` are sent
- **THEN** both are `404` `source_not_found`

### Requirement: Upload a CSV

`POST /api/v1/sources/csv?key=<key>&name=<name>` with `Content-Type: text/csv` (a charset parameter is allowed) and the file as the raw body SHALL load the file into the sandbox database through `loadCsv` of `@paneloom/data` (default limits, a new dataset id derived from a random value, `grantTo` the user name of `SANDBOX_READER_URL`), register a `csv` source, and answer `201` with the source view including `dataset`. The optional header `x-paneloom-filename` is passed as the file name. Failure answers: `503` `csv_disabled` when the sandbox variables are not set; `415` `unsupported_media_type` for another content type; `400` `invalid_request` for a missing or invalid `key` or `name` (same rules as above); `409` `source_key_taken`; `413` `payload_too_large` above the byte limit (the body SHALL NOT be buffered beyond the limit); `422` `csv_invalid` when `loadCsv` rejects the file (the message carries the `DataError` code, for example `csv_too_many_rows`, never file content); and if registering fails after loading, the dataset SHALL be dropped. The `422` body SHALL also carry `reason`, the `DataError` code as a string (for example `csv_malformed`), and, when the error has one, `row`, the 1-based record number of `details.row` (the header being 1); it SHALL carry no other part of the file. `reason` and `row` are additive: the status, `error` and `message` are unchanged. The reader role of the sandbox SHALL be the connection used for queries on the source. A csv source SHALL never receive a writable connection.

#### Scenario: Upload

- **GIVEN** the sandbox configured and the body `id,name,amount\n1,a,10\n2,b,20\n`
- **WHEN** `POST /api/v1/sources/csv?key=sales&name=Sales` is sent with `Content-Type: text/csv`
- **THEN** the status is `201`, `type` is `"csv"`, `dataset.rowCount` is `2`, `dataset.columns` are `[{ name: "id", type: "number" }, { name: "name", type: "text" }, { name: "amount", type: "number" }]`, and `GET /api/v1/sources/<id>/schema` lists one table with those columns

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

`GET /api/v1/sources/:id/schema?samples=<n>` SHALL answer `200` with the group 3 `Schema` of the source, obtained by introspection with `redactDefaults: true`, the redactions of the stored settings (`redactColumns`) and `samples` (an integer from 0 to 5, default `0`; another value is `400` `invalid_request`). Sample values appear only when `samples` is above 0 and never for redacted columns. Introspection failing because the source cannot be reached SHALL answer `502` `source_unreachable`.

#### Scenario: Schema of the CRM source

- **WHEN** `GET /api/v1/sources/<id>/schema` is sent for the registered `CRM`
- **THEN** the body has `namespace` `"crm"` and one table `leads` whose columns `id`, `name`, `stage`, `amount`, `created_at`, `closed` have the logical types of `packages/catalog/fixtures/source-schema.crm.json`, and no column has a `samples` key

#### Scenario: Samples and redaction

- **GIVEN** the settings `redactColumns` `["name"]`
- **WHEN** the schema is requested with `samples=2`, and with `samples=6`
- **THEN** the first has at most 2 samples for each non-redacted column and none for `name` (which carries `redacted: true`), the second is `400` `invalid_request`

#### Scenario: Source goes away

- **GIVEN** the database of the source stopped
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_unreachable` and the service still answers `/livez` `200`

### Requirement: Settings

`GET /api/v1/settings` SHALL answer `200` `{ includeSamples: boolean, redactColumns: string[], model: { provider, location, target, categories: { schema: true, request: true, samples: boolean }, allowRemote: boolean, model: string } }`: the first two from the store (defaults `false` and `[]`), `model` from the configured provider through `describeEgress` (with `includeSamples` of the stored settings), `allowRemote` from `MODEL_ALLOW_REMOTE` and `model` the configured model name. `PUT /api/v1/settings` with `{ includeSamples, redactColumns }` (both required, no other key; `redactColumns` at most 100 strings of 1 to 128 characters without control characters) SHALL store them and answer `200` with the same body as `GET`. `allowRemote` cannot be changed through the API. The call SHALL NOT contact the model.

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

`sources` SHALL have a nullable `currency` (migration `0009_source_currency.sql`), `NULL` or three upper-case letters, and an upgrade fixture generation SHALL cover the migration. Every route that returns a source SHALL return `currency` (a code or `null`). `POST /api/v1/sources` and `POST /api/v1/sources/csv` SHALL accept an optional `currency` (a query parameter for the CSV route). `PATCH /api/v1/sources/:id` SHALL be admin only, accept only `{ currency }` (a code or `null`), answer the updated source and answer 404 `source_not_found` for an unknown id. A code SHALL be valid only when `Intl.supportedValuesOf("currency")` contains it; any other value or key SHALL be 400 `invalid_request` with its path. A change SHALL be written to the structured log with the source id, the code and the actor id.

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
