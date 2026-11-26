## MODIFIED Requirements

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with the file drop zone `FileDrop` labelled "CSV file" (`accept=".csv,.tsv,text/csv,text/tab-separated-values"`, required, hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."), "Name" (required, prefilled with the readable name of the file name without its extension (`readable-names`), so `ariel_product_metrics.csv` is "Ariel product metrics"; with the hint of "Name" in "Connect PostgreSQL", the key shown as there), the currency select (labelled "Show money values in", see "An admin sets a source's currency"), an `info` `Notice` "The file is stored in this server's sandbox database. Formulas are not run." and the buttons "Upload" and "Cancel". "Upload" SHALL NOT be disabled by missing values, only while a request is in flight; on submit with no file the zone shows "Choose a CSV file to upload." and focus goes to it, with an empty Name shown as in "Connect PostgreSQL". There SHALL be no "Key" field. Submitting SHALL call `POST /api/v1/sources/csv?name=<name>` (value URL-encoded; `currency` only when chosen; no `key`, so the server derives it) with `Content-Type: text/csv`, the header `x-paneloom-filename` (the file name; also for a `.tsv` file, the server finds the separator itself) and the file as the body, put the zone in its uploading state (the file name, an indeterminate progress bar and a button "Cancel" that aborts the request), and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. A failure SHALL be shown with the message and the advice of the table in the design of `form-components` (what is wrong and how to fix it, never a code): a problem of the file is the error of the zone; a `400` that names `/name` is the error of Name; a problem of the server is a `role="alert"` `Notice` at the top of the form.

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=Sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

#### Scenario: No key field

- **WHEN** the user picks `Shop orders.csv`
- **THEN** Name is `Shop orders`, the hint under it ends with "Key: shop_orders", and there is no textbox named "Key"

#### Scenario: A tab separated file

- **WHEN** the user picks `sales.tsv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=Sales` with `content-type: text/csv` and `x-paneloom-filename: sales.tsv`, and the hint under the zone reads "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."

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
