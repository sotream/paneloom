## MODIFIED Requirements

### Requirement: Upload a CSV

"Upload CSV" SHALL open a `dialog` of that name with a required `FileDrop` "CSV file", a required "Name" (prefilled from the file name, `readable-names`), the currency select "Show money values in", "Upload" and "Cancel". No "Key" field; no `Notice` unless there is an error. The file field hint SHALL be: "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it."

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=Sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

#### Scenario: No key field

- **WHEN** the user picks `Shop orders.csv`
- **THEN** Name is `Shop orders`, the hint under it ends with "Key: shop_orders", and there is no textbox named "Key"

#### Scenario: A tab separated file

- **WHEN** the user picks `sales.tsv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=Sales` with `content-type: text/csv` and `x-paneloom-filename: sales.tsv`, and the hint under the zone reads "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it."

#### Scenario: A name from a file name

- **WHEN** the user picks `ariel_product_metrics.csv`
- **THEN** Name is "Ariel product metrics" and the hint under it ends with "Key: ariel_product_metrics"

#### Scenario: No file

- **WHEN** the user presses "Upload" with no file chosen
- **THEN** no call is made, the zone shows "Choose a CSV file to upload." and focus is on its "Choose file" button

#### Scenario: Cancel upload

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Cancel" in the zone
- **THEN** the request was aborted, the zone shows the file again, the form stays open with the values, and no error is shown

#### Scenario: Failures

- **GIVEN** `API` answers `413`, `415`, `422` (`reason` `csv_empty`), `503` in turn
- **THEN** the zone shows "That file is larger than 50 MB. ...", "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv.", "The file is empty. ..." and a `Notice` with "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings."

#### Scenario: A file name in camel case or with an acronym

- **WHEN** the user picks `OrderLines.csv`, and then `api_logs.csv`
- **THEN** Name is "Order Lines" with the hint ending "Key: order_lines", and then "API logs" with the hint ending "Key: api_logs"

#### Scenario: A name the person typed is kept

- **WHEN** the user picks `shop_orders.csv`, changes Name to "shop_orders" and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=shop_orders`, and the source card shows "shop_orders"

## ADDED Requirements

### Requirement: Upload a CSV sends the file

"Upload" SHALL be disabled only while a request is in flight. Submit SHALL call `POST /api/v1/sources/csv?name=<name>` (URL-encoded; `currency` only when chosen; no `key`) with `Content-Type: text/csv` (for `.tsv` too), `x-paneloom-filename` and the file as body. In flight the zone SHALL show the file name, an indeterminate bar and "Cancel", which aborts. On `201` the form SHALL close and the source SHALL be listed with "<n> rows, <m> columns".

#### Scenario: In flight

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Upload"
- **THEN** "Upload" is disabled and the zone shows the progress bar and "Cancel"

### Requirement: Upload a CSV shows its failures in place

With no file, submit SHALL show "Choose a CSV file to upload." on the zone and focus it; an empty Name SHALL be shown as in "Connect PostgreSQL". A failure SHALL show the message and advice of the table in the design of `form-components`, never a code: a problem of the file as the zone's error, a `400` naming `/name` on Name, a problem of the server as a `role="alert"` `Notice` at the top of the form.

#### Scenario: A server problem

- **GIVEN** `API` answers `503`
- **THEN** a `role="alert"` `Notice` is at the top of the form

### Requirement: Replace file shows the limits hint only

The hint under the file field of "Replace the file of a CSV source" SHALL stay "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns." and SHALL NOT say that Paneloom keeps a copy.

#### Scenario: Step 1 of Replace file

- **WHEN** an admin opens "Replace file"
- **THEN** the hint under the zone reads exactly "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."
