# source-screens Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Sources list and first run

`#/sources` SHALL show the heading "Sources" and, while loading `GET /api/v1/sources`, an element `role="status"` with "Loading sources...". With no source it SHALL show the first-run text "No data source yet. Connect a PostgreSQL database or upload a CSV file to start." and the two actions "Connect PostgreSQL" and "Upload CSV". With sources it SHALL show a list; each item shows the name, a badge "PostgreSQL" or "CSV", the link "View data" (`#/sources/<id>`) with the accessible name "View data of <name>", and the button "Delete" with the accessible name "Delete <name>". A failed load SHALL show `role="alert"` "The sources could not be loaded." with the button "Try again".

#### Scenario: First run

- **GIVEN** `GET /api/v1/sources` answers `{ "sources": [] }`
- **WHEN** `go("#/sources")`
- **THEN** "Loading sources..." is shown first, then the first-run text and both actions

#### Scenario: List

- **GIVEN** the answer holds `SRC` and a csv source `{ id: "s2", key: "sales", name: "Sales", type: "csv", dataset: { table: "sales", rowCount: 2, columns: [] } }`
- **THEN** the items show "CRM" with "PostgreSQL" and "Sales" with "CSV", and the links "View data of CRM" and "View data of Sales" point to `#/sources/s1` and `#/sources/s2`

#### Scenario: Load fails

- **GIVEN** `GET /api/v1/sources` answers `500`
- **THEN** the alert "The sources could not be loaded." and "Try again" are shown, and pressing it calls the endpoint again

### Requirement: Connect PostgreSQL

"Connect PostgreSQL" SHALL open a form (`role="dialog"`, name "Connect PostgreSQL") built from the form components of `form-components`, with the fields "Key" (required, hint: "Lowercase letters, digits, underscore, up to 32."), "Name" (required), "Connection URL" (required, a `PasswordField`: `type="password"` while masked, `autocomplete="off"`, with the button "Show password" / "Hide password") and "Schema" (optional, hint "Defaults to public"), the currency select, the buttons "Connect" and "Cancel", and a help text that says to use a read-only role and shows this statement for the person to adapt: `CREATE ROLE paneloom_reader LOGIN PASSWORD '...'; GRANT USAGE ON SCHEMA public TO paneloom_reader; GRANT SELECT ON ALL TABLES IN SCHEMA public TO paneloom_reader;`. "Connect" SHALL NOT be disabled by missing or invalid values, only while a request is in flight. Validation SHALL follow "Validation timing" of `form-components`: Key must match `^[a-z][a-z0-9_]{0,31}$` (the field then shows "Use up to 32 lowercase letters, digits or underscores, starting with a letter." when it loses focus, and again on submit), and an empty Key, Name or Connection URL shows "Enter a key: lowercase letters, digits and underscores, up to 32.", "Enter a name for this source." or "Enter the connection URL of the database." on submit; on submit with an invalid field no call is made and focus goes to the first invalid field. Submitting a valid form SHALL call `POST /api/v1/sources` with `{ key, name, type: "postgres", url, schema? }` (`schema` only when filled) and, on `201`, close the form, add the source to the list and set focus on the new item. Failures: `409 source_key_taken` SHALL be the error of the Key field, "That key is already used. Choose another one.", with focus on Key; the others SHALL show `role="alert"` inside the form: `422 source_unreachable` "Could not connect with these details. Check the URL, the role and the schema."; `400` "Some details are not valid. Check the key and the name."; others the generic message. After a failure the entered values stay, except the URL field, which is cleared. The connection URL SHALL never be shown after submit, in a message or in the DOM outside its field.

#### Scenario: Connect

- **WHEN** the user opens the form, fills Key `crm`, Name `CRM`, URL `postgres://r:pw@h/db`, Schema `crm` and presses "Connect"
- **THEN** `POST /api/v1/sources` was called with `{ key: "crm", name: "CRM", type: "postgres", url: "postgres://r:pw@h/db", schema: "crm" }`, the form closes, and "CRM" is in the list

#### Scenario: No schema sent when empty

- **WHEN** the Schema field is left empty
- **THEN** the body has no `schema` key

#### Scenario: Validation

- **WHEN** Key is `CRM` and the user leaves the field
- **THEN** the Key field shows "Use up to 32 lowercase letters, digits or underscores, starting with a letter." in place of its hint, and "Connect" is not disabled; pressing it sends no request and puts focus on Key

#### Scenario: Failures

- **GIVEN** `API` answers `409` then `422`
- **WHEN** the user presses "Connect" twice
- **THEN** Key shows "That key is already used. Choose another one." with focus on it, then the alert is "Could not connect with these details. Check the URL, the role and the schema.", the Key and Name keep their values and the URL field is empty

#### Scenario: Secret stays out of the DOM

- **WHEN** the form was submitted with URL `postgres://r:pw-canary@h/db`
- **THEN** `document.body.innerHTML` does not contain `pw-canary`

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with the file drop zone `FileDrop` labelled "CSV file" (`accept=".csv,text/csv"`, required, hint "One .csv file, up to 50 MB, 1,000,000 rows and 200 columns."), "Key" and "Name" (prefilled from the file name without extension, lowercased for the key where valid), the currency select, the buttons "Upload" and "Cancel", and the text "The file is stored in this server's sandbox database. Formulas are not run." "Upload" SHALL NOT be disabled by missing values, only while a request is in flight; on submit with no file the zone shows "Choose a CSV file to upload." and focus goes to it, with an invalid or empty Key or Name shown as in "Connect PostgreSQL". Submitting SHALL call `POST /api/v1/sources/csv?key=<key>&name=<name>` (values URL-encoded) with `Content-Type: text/csv`, the header `x-paneloom-filename` (the file name) and the file as the body, put the zone in its uploading state (the file name, an indeterminate progress bar and a button "Cancel" that aborts the request), and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. A failure SHALL be shown with the message and the advice of the table in the design of `form-components` (what is wrong and how to fix it, never a code): a problem of the file is the error of the zone; `409` is the error of Key; a problem of the server is a `role="alert"` `Notice` at the top of the form.

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?key=sales&name=sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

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

### Requirement: Delete a source

"Delete <name>" SHALL open a dialog (`role="alertdialog"`, name "Delete <name>?") with the text "This removes the connection. Dashboards that use it must be deleted first." and the buttons "Delete" and "Cancel" (focus starts on "Cancel"; Escape cancels). "Delete" SHALL call `DELETE /api/v1/sources/<id>`; on `204` the item is removed (and the first-run text shows when it was the last); `409 source_in_use` shows `role="alert"` "This source has dashboards. Delete them first."; `404` removes the item silently; others show the generic message.

#### Scenario: Delete

- **WHEN** the user presses "Delete CRM" then "Delete"
- **THEN** `DELETE /api/v1/sources/s1` was called and "CRM" is gone

#### Scenario: In use

- **GIVEN** `API` answers `409`
- **THEN** the alert "This source has dashboards. Delete them first." is shown and the item stays

#### Scenario: Escape

- **WHEN** the dialog is open and Escape is pressed
- **THEN** it closes, no call was made, and focus returns to "Delete CRM"

### Requirement: Data overview

`#/sources/<id>` SHALL load `GET /api/v1/sources/<id>` and `GET /api/v1/sources/<id>/schema` and show the heading with the source name, a "Back to sources" link, and for each table a section with the heading "<table> (<kind>)" and a `<table>` with the columns "Column", "Type", "Nullable" and one row per column (type as `number`, `text`, `boolean`, `date`, `timestamp`, `other`; nullable "yes" or "no"; a redacted column shows "hidden"). A checkbox "Show sample values" (default off) SHALL request the schema again with `samples=3` and add a column "Samples" with up to 3 values (long text cut at 40 characters with an ellipsis); with the box off the request carries no `samples` parameter. The text "Sample values are shown here only. They go to the model only if you turn on "Send sample values" in Settings." SHALL be next to the checkbox. If `truncated` is true the note "The list is cut: the source has more tables than are shown." SHALL show. A `404 source_not_found` shows the heading "Source not found" with a link back; a `502` shows `role="alert"` "The data source could not be reached." with "Try again".

#### Scenario: Tables

- **GIVEN** the schema answer is `SCHEMA`
- **WHEN** `go("#/sources/s1")`
- **THEN** the heading "CRM", the section "leads (table)" and the rows `id number no`, `stage text yes` are shown, and the schema call had no `samples` parameter

#### Scenario: Samples

- **WHEN** the user ticks "Show sample values"
- **THEN** a call with `samples=3` is made and the column "Samples" appears with the values of the answer

#### Scenario: Unreachable

- **GIVEN** the schema answers `502`
- **THEN** the alert "The data source could not be reached." and "Try again" are shown
