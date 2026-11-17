## MODIFIED Requirements

### Requirement: Upload CSV uses the drop zone and says what to do

The Upload CSV form SHALL use `FileDrop` with `accept=".csv,.tsv,text/csv,text/tab-separated-values"` under the label "CSV file" (required) with the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns." (the first sentence is the designer's wording; the limits of the server: 52428800 bytes, `maxRows` 1000000, `maxColumns` 200). A file is accepted for upload when exactly one file is given, its name ends in `.csv` or `.tsv` (any case) or its type is `text/csv` or `text/tab-separated-values`, it is not empty and it is not larger than 52428800 bytes; otherwise the field SHALL show the error of the first failed check and no file is kept. Choosing or dropping an accepted file SHALL select it, prefill "Name" from the file name without extension and "Key" as today. On submit the form SHALL call `POST /api/v1/sources/csv` as today with the zone in `uploading` and its Cancel aborting the request: after Cancel the zone is `selected` again with the file, the form keeps its values and no error is shown. A failure SHALL be shown according to the table in the design (message and what to do, per status, error and reason): a failure caused by the file is the error of the zone, a failure caused by the server, the key or the name is shown as the validation policy says (a `Notice` or the error of the key or name), and in both cases the person keeps the form. The text of a `csv_malformed` failure with a `row` SHALL say that every row must use the same separator, a comma, semicolon or tab, and SHALL NOT say "separated by commas"; a `415` SHALL say "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv." No message SHALL contain a code. The text "The file is stored in this server's sandbox database. Formulas are not run." stays.

#### Scenario: Choose a file

- **WHEN** the user chooses `sales.csv` with the keyboard-operated button
- **THEN** the zone shows `sales.csv` and its size, "Name" is `sales` and "Key" is `sales`

#### Scenario: Not a CSV

- **WHEN** `report.pdf` is dropped
- **THEN** the zone is in `error` with "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV." and no request is made

#### Scenario: A tab separated file

- **WHEN** `sales.tsv` is chosen, and a file `data.txt` with the type `text/tab-separated-values`, and `data.txt` with the type `text/plain`
- **THEN** the first two are accepted (the zone shows the name and size) and the third is refused with the message of "Not a CSV"

#### Scenario: Two files

- **WHEN** two files are dropped
- **THEN** the zone is in `error` with "Drop one file at a time. Choose the file you want to upload." and neither is kept

#### Scenario: Too large before sending

- **WHEN** a file of 52428801 bytes is chosen
- **THEN** the zone is in `error` with the message for a file above the limit, and no request is made

#### Scenario: The malformed row text

- **WHEN** the table of messages is read for a `csv_malformed` failure with `row` 7
- **THEN** the text starts "Row 7 could not be read. Row 1 is the column names.", mentions comma, semicolon and tab, and does not contain "separated by commas"

#### Scenario: A file the server rejects

- **GIVEN** the server answers `422` `csv_invalid` with `reason` `csv_malformed`, `row` 5 and the file `sales.csv`
- **WHEN** the user presses "Upload"
- **THEN** the zone shows the error for a row with too many values naming row 5 ("Row 5 has more values than the header has columns. ..."), no code is shown, the form keeps its values and focus is on the file button

#### Scenario: Cancel

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Cancel" in the zone
- **THEN** the request was aborted, the zone is `selected` again, the status region says "Upload cancelled." and no error is shown

#### Scenario: Every error has a message

- **WHEN** the table of messages is checked against the loader's error codes and the statuses of the route
- **THEN** every code that the route can return, and every status listed in the design, has a message, and a code that is not known gets the generic message for a rejected file
