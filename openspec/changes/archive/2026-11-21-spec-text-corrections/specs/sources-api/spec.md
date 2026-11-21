## MODIFIED Requirements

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
