## ADDED Requirements

Scenarios use the fixtures of `app-shell` (`API`, `STORE`, `SRC`) with a signed-in app. Screen text is exact. `SCHEMA` is `{ namespace: "crm", truncated: false, tables: [{ name: "leads", kind: "table", columns: [{ name: "id", type: "number", nativeType: "integer", nullable: false }, { name: "stage", type: "text", nativeType: "text", nullable: true }] }] }`.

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

"Connect PostgreSQL" SHALL open a form (`role="dialog"`, name "Connect PostgreSQL") with the fields "Key" (help: lowercase letters, digits, underscore, up to 32), "Name", "Connection URL" (`type="password"`, `autocomplete="off"`) and "Schema" (optional, help "Defaults to public"), the buttons "Connect" and "Cancel", and a help text that says to use a read-only role and shows this statement for the person to adapt: `CREATE ROLE paneloom_reader LOGIN PASSWORD '...'; GRANT USAGE ON SCHEMA public TO paneloom_reader; GRANT SELECT ON ALL TABLES IN SCHEMA public TO paneloom_reader;`. "Connect" SHALL be disabled until Key, Name and Connection URL are non-empty and Key matches `^[a-z][a-z0-9_]{0,31}$` (the field then shows the message "Use lowercase letters, digits and underscore, starting with a letter."). Submitting SHALL call `POST /api/v1/sources` with `{ key, name, type: "postgres", url, schema? }` (`schema` only when filled) and, on `201`, close the form, add the source to the list and set focus on the new item. Failures SHALL show `role="alert"` inside the form and keep the entered values except the URL field, which is cleared: `409 source_key_taken` "That key is already used."; `422 source_unreachable` "Could not connect with these details. Check the URL, the role and the schema."; `400` "Some details are not valid."; others the generic message. The connection URL SHALL never be shown after submit, in a message or in the DOM outside its field.

#### Scenario: Connect

- **WHEN** the user opens the form, fills Key `crm`, Name `CRM`, URL `postgres://r:pw@h/db`, Schema `crm` and presses "Connect"
- **THEN** `POST /api/v1/sources` was called with `{ key: "crm", name: "CRM", type: "postgres", url: "postgres://r:pw@h/db", schema: "crm" }`, the form closes, and "CRM" is in the list

#### Scenario: No schema sent when empty

- **WHEN** the Schema field is left empty
- **THEN** the body has no `schema` key

#### Scenario: Validation

- **WHEN** Key is `CRM`
- **THEN** the message "Use lowercase letters, digits and underscore, starting with a letter." is shown and "Connect" is disabled

#### Scenario: Failures

- **GIVEN** `API` answers `409` then `422`
- **WHEN** the user presses "Connect" twice
- **THEN** the alerts are "That key is already used." then "Could not connect with these details. Check the URL, the role and the schema.", the Key and Name keep their values and the URL field is empty

#### Scenario: Secret stays out of the DOM

- **WHEN** the form was submitted with URL `postgres://r:pw-canary@h/db`
- **THEN** `document.body.innerHTML` does not contain `pw-canary`

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with "CSV file" (`type="file"`, `accept=".csv,text/csv"`), "Key", "Name" (prefilled from the file name without extension, lowercased for the key where valid), the buttons "Upload" and "Cancel", and the text "The file is stored in this server's sandbox database. Formulas are not run." "Upload" SHALL be disabled until a file, a valid key and a name exist. Submitting SHALL call `POST /api/v1/sources/csv?key=<key>&name=<name>` (values URL-encoded) with `Content-Type: text/csv`, the header `x-paneloom-filename` (the file name) and the file as the body, show `role="status"` "Uploading..." with a button "Cancel upload" that aborts the request, and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. Failures SHALL show `role="alert"`: `409` "That key is already used."; `413` "That file is too large. The limit is 50 MB."; `415` "Only CSV files can be uploaded."; `422 csv_invalid` "That file could not be read as CSV."; `503 csv_disabled` "CSV upload is not set up on this server."; others the generic message.

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?key=sales&name=sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

#### Scenario: Cancel upload

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Cancel upload"
- **THEN** the request was aborted, the form stays open with the values, and no alert is shown

#### Scenario: Failures

- **GIVEN** `API` answers `413`, `415`, `422`, `503` in turn
- **THEN** the alerts are the four sentences above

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
