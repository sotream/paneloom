## MODIFIED Requirements

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with the file drop zone `FileDrop` labelled "CSV file" (`accept=".csv,text/csv"`, required, hint "One .csv file, up to 50 MB, 1,000,000 rows and 200 columns."), "Name" (required, prefilled with a human name made from the file name: the extension is dropped, runs of `_`, `-` and `.` become one space and the first letter is a capital, so `ariel_product_metrics.csv` is "Ariel product metrics"; with the hint of "Name" in "Connect PostgreSQL", the key shown as there), the currency select (labelled "Show money values in", see "An admin sets a source's currency"), an `info` `Notice` "The file is stored in this server's sandbox database. Formulas are not run." and the buttons "Upload" and "Cancel". "Upload" SHALL NOT be disabled by missing values, only while a request is in flight; on submit with no file the zone shows "Choose a CSV file to upload." and focus goes to it, with an empty Name shown as in "Connect PostgreSQL". There SHALL be no "Key" field. Submitting SHALL call `POST /api/v1/sources/csv?name=<name>` (value URL-encoded; `currency` only when chosen; no `key`, so the server derives it) with `Content-Type: text/csv`, the header `x-paneloom-filename` (the file name) and the file as the body, put the zone in its uploading state (the file name, an indeterminate progress bar and a button "Cancel" that aborts the request), and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. A failure SHALL be shown with the message and the advice of the table in the design of `form-components` (what is wrong and how to fix it, never a code): a problem of the file is the error of the zone; a `400` that names `/name` is the error of Name; a problem of the server is a `role="alert"` `Notice` at the top of the form.

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=Sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

#### Scenario: No key field

- **WHEN** the user picks `Shop orders.csv`
- **THEN** Name is `Shop orders`, the hint under it ends with "Key: shop_orders", and there is no textbox named "Key"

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
- **THEN** the zone shows "That file is larger than 50 MB. ...", "Only CSV files can be uploaded. ...", "The file is empty. ..." and a `Notice` with "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings."

## ADDED Requirements

### Requirement: A new source is washed once, and focus is not a frame

When a source has just been added, its row SHALL take focus and SHALL be washed with `accent-wash` that fades out over a few seconds and then is gone (under reduced motion the wash is held and then removed without a fade). The row SHALL draw the focus outline only for `:focus-visible`, so a row that took focus after a click is not framed. The row SHALL NOT repeat "View data" in its "⋯" menu: the link in the row is the one place.

#### Scenario: A source was added

- **WHEN** a source is added
- **THEN** its row has the wash class until its animation ends, and the menu of a PostgreSQL source holds "Delete source" only
