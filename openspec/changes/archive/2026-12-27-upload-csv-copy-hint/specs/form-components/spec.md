## MODIFIED Requirements

### Requirement: Upload CSV uses the drop zone and says what to do

Upload CSV SHALL use `FileDrop` labelled "CSV file" (required), `accept=".csv,.tsv,text/csv,text/tab-separated-values"`, with the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it." An error replaces the hint. Choosing or dropping an accepted file SHALL select it and prefill "Name". No `Notice` about the sandbox or formulas SHALL show.

#### Scenario: Choose a file

- **WHEN** the user chooses `sales.csv` with the keyboard-operated button
- **THEN** the zone shows `sales.csv` and its size, "Name" is "Sales" and there is no "Key" field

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

## ADDED Requirements

### Requirement: Upload CSV checks the file before sending

A file SHALL be accepted when exactly one is given, its name ends in `.csv` or `.tsv` (any case) or its type is `text/csv` or `text/tab-separated-values`, it is not empty and it is at most 52428800 bytes (the server also limits to 1000000 rows and 200 columns). Otherwise the field SHALL show the error of the first failed check and keep no file.

#### Scenario: Empty file

- **WHEN** a file of 0 bytes named `sales.csv` is chosen
- **THEN** the zone shows the message for an empty file and no file is kept

### Requirement: Upload CSV keeps the form after cancel or failure

Submit SHALL keep the zone `uploading` with a Cancel that aborts; after it the zone SHALL be `selected` with the file, values kept, no error. A failure SHALL follow the table in the design: caused by the file, on the zone; by the server or the name, as the validation policy says. No message SHALL hold a code. A `csv_malformed` with a `row` SHALL say every row uses the same separator (comma, semicolon or tab), not "separated by commas".

#### Scenario: A wrong type at the server

- **GIVEN** the server answers `415`
- **THEN** the zone shows "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv." and the form keeps its values
