# source-screens Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Sources list and first run

`#/sources` SHALL follow `app-navigation` "List page layout" (no visible title, the visually hidden `h1` "Sources") and, while loading `GET /api/v1/sources`, an element `role="status"` with "Loading sources...". With sources it SHALL show a grid of source cards ("A source card"; the grid of "Page frame and grid") and the toolbar row: for an admin "Add source" first, then the count "2 sources"; for another role the count only (`app-navigation` "The toolbar row of a list page"). With no source it SHALL show the empty state of "The empty Sources page" and no toolbar row. A failed load SHALL show `role="alert"` "The sources could not be loaded." with the button "Try again".

#### Scenario: First run

- **GIVEN** `GET /api/v1/sources` answers `{ "sources": [] }`
- **WHEN** `go("#/sources")`
- **THEN** "Loading sources..." is shown first, then the empty state with its two actions for an admin

#### Scenario: List

- **GIVEN** the answer holds `SRC` and a csv source `{ id: "s2", key: "sales", name: "Sales", type: "csv", dataset: { table: "sales", rowCount: 2, columns: [] } }`
- **THEN** two cards show "CRM" with the label "PostgreSQL" and "Sales" with the label "CSV", and the links "View data of CRM" and "View data of Sales" point to `#/sources/s1` and `#/sources/s2`

#### Scenario: Load fails

- **GIVEN** `GET /api/v1/sources` answers `500`
- **THEN** the alert "The sources could not be loaded." and "Try again" are shown, and pressing it calls the endpoint again

### Requirement: Connect PostgreSQL

"Connect PostgreSQL" SHALL open a form (`role="dialog"`, name "Connect PostgreSQL") built from the form components of `form-components`, with the fields "Name" (required, hint "Shown in Sources and in the chat." and, once Name is not empty, the same hint followed by " Key: <key>", where <key> is `deriveSourceKey` of `@paneloom/catalog` applied to the name and to the keys of the sources the page has loaded), "Host" and "Port" on one row (Host required, Port 96 px wide, a number field with the value `5432`), "Database" (required), "User" (required, hint "Use a read-only role. Paneloom only reads data.") and "Password" (required, a `PasswordField`: `type="password"` while masked, `autocomplete="off"`, with the button "Show password" / "Hide password"). Below them SHALL be a section "Advanced", a disclosure that is closed when the form opens, holding "Schema" (optional, hint "Defaults to public."), "SSL mode", "CA certificate" and the currency select. "SSL mode" SHALL be a select with the options "Default", "Verify full", "Encrypt without verifying" and "Disable", "Default" selected, and its hint SHALL follow the selected option: "Default" "Verifies the server for remote hosts. No encryption for localhost."; "Verify full" "Encrypts and checks the server's certificate and name. Stops a man-in-the-middle."; "Encrypt without verifying" "Encrypts, but does not check who the server is. Does not stop a man-in-the-middle."; "Disable" "Sends the password and the data without encryption. Does not stop a man-in-the-middle." "CA certificate" SHALL be an optional multi-line text field (a `TextArea`, in a monospace face, 6 rows, hint "PEM format. Leave it empty to use the usual public authorities. A server with a private or self-signed certificate needs its CA certificate here. It is used for this source only.") that is shown while SSL mode is "Default" or "Verify full" and not shown for "Encrypt without verifying" and "Disable" (what was typed is kept while it is hidden and is not sent). The buttons SHALL be "Test connection" (the ghost button, left of the others), "Cancel" and "Connect". There SHALL be no "Key" field, no "Connection URL" field and no `CREATE ROLE` statement. The Connection URL stays in the API for scripts and is not in the app. "Connect" and "Test connection" SHALL NOT be disabled by missing or invalid values, only while a request is in flight. Validation SHALL follow "Validation timing" of `form-components`; an empty Name, Host, Database, User or Password shows "Enter a name for this source.", "Enter the host name or IP address of the database server.", "Enter the name of the database.", "Enter the database user." or "Enter the password of this user." on submit; a Host that holds `://`, a space, `/`, `@`, `?` or `#`, or a `:` and is not an IPv6 address shows "Enter only the host name or IP address, without postgres://, a port or a path." when it loses focus; a Port that is not an integer from 1 to 65535 shows "Enter a port number from 1 to 65535."; a CA certificate that is not empty and does not start (after white space) with `-----BEGIN CERTIFICATE-----` or is longer than 524288 characters shows "Paste the certificate in PEM format, starting with -----BEGIN CERTIFICATE-----. It must be smaller than 512 KB." when it loses focus; on submit with an invalid field no call is made and focus goes to the first invalid field. Submitting a valid form SHALL call `POST /api/v1/sources` with `{ name, type: "postgres", host, port, database, user, password }` and, only when set, `schema`, `sslmode` (`verify-full`, `no-verify` or `disable`; "Default" sends none), `caCertificate` (the text of the field, only while the field is shown and not empty) and `currency`; it SHALL send no `key` and no `url`, so the server derives the key. On `201` it SHALL close the form, add the source to the list and set focus on the new item. A failure SHALL be shown as "Messages for a failed connection" says. A `400` with an issue path `/host`, `/port`, `/database`, `/user`, `/password`, `/schema`, `/caCertificate` or `/name` SHALL be the error of that field (with the sentences above, or "Enter a schema name of up to 63 characters.", "The database name cannot contain / ? # ; : @ & = + $ or a comma." and, for the CA certificate, the sentence of the server), with focus on it and Advanced open when the field is inside it; a `429` the fixed sentence of the app; other failures the generic message. After a failure the entered values stay, except Password, which is emptied and reports nothing until the next submit. The password SHALL never be shown after submit, in a message or in the DOM outside its input.

#### Scenario: Connect

- **WHEN** the user opens the form, fills Name `CRM`, Host `db.internal`, Database `crm`, User `reader`, Password `pw` and presses "Connect"
- **THEN** `POST /api/v1/sources` was called with `{ name: "CRM", type: "postgres", host: "db.internal", port: 5432, database: "crm", user: "reader", password: "pw" }`, with no `key`, `url`, `schema`, `sslmode`, `caCertificate` or `currency`, the form closes, and "CRM" is in the list

#### Scenario: Advanced

- **WHEN** the form opens, and then the user opens "Advanced", types Schema `sales`, chooses SSL mode "Verify full", pastes a PEM certificate in "CA certificate", chooses the currency `EUR`, and connects
- **THEN** the section was closed at first, and the call also carries `schema: "sales"`, `sslmode: "verify-full"`, `caCertificate` with the pasted text and `currency: "EUR"`

#### Scenario: The options of SSL mode

- **WHEN** "Advanced" is open
- **THEN** SSL mode has the options "Default", "Verify full", "Encrypt without verifying" and "Disable" in that order, with the values (none), `verify-full`, `no-verify` and `disable`, and no option is named "Require"

#### Scenario: The hints say what is not stopped

- **WHEN** the user chooses "Encrypt without verifying", and then "Disable"
- **THEN** the hint under SSL mode reads "Encrypts, but does not check who the server is. Does not stop a man-in-the-middle." and then "Sends the password and the data without encryption. Does not stop a man-in-the-middle."

#### Scenario: The CA certificate depends on the mode

- **GIVEN** a pasted PEM certificate in "CA certificate"
- **WHEN** the user chooses "Disable" and connects, and then chooses "Default" and connects
- **THEN** the textbox "CA certificate (optional)" is not shown while "Disable" is chosen, the first call carries no `caCertificate`, and the second carries it

#### Scenario: A CA certificate that is not a certificate

- **WHEN** the user types `hello` in "CA certificate" and leaves the field
- **THEN** the field shows "Paste the certificate in PEM format, starting with -----BEGIN CERTIFICATE-----. It must be smaller than 512 KB." in place of its hint, "Connect" is not disabled, and pressing it sends no request and puts focus on the field

#### Scenario: The key hint

- **WHEN** the user types `Shop orders` in Name, and a loaded source has the key `shop_orders`
- **THEN** the hint under Name reads "Shown in Sources and in the chat. Key: shop_orders_2", and with Name empty it reads "Shown in Sources and in the chat."

#### Scenario: No fields for the old form

- **WHEN** the form is read by role
- **THEN** there is no textbox named "Key" or "Connection URL", the textboxes "Name", "Host", "Port", "Database", "User" and "Password" have `aria-required="true"`, and "Schema (optional)" and "CA certificate (optional)" are inside the "Advanced" section

#### Scenario: Validation

- **WHEN** Host is `postgres://db` and the user leaves the field
- **THEN** the Host field shows "Enter only the host name or IP address, without postgres://, a port or a path." in place of its hint, and "Connect" is not disabled; pressing it sends no request and puts focus on Host

#### Scenario: A failure

- **GIVEN** `API` answers `422` with `reason` `auth_failed`
- **WHEN** the user presses "Connect"
- **THEN** a Notice above the buttons says "The user or password was refused. Check them and try again.", the other fields keep their values, Password is empty and has focus

#### Scenario: A server answer for the CA field

- **GIVEN** `API` answers `400` with an issue at `/caCertificate`
- **WHEN** the user presses "Connect" with Advanced closed
- **THEN** Advanced is open and the CA certificate field shows the sentence of the server with focus on it

#### Scenario: Secret stays out of the DOM

- **WHEN** the form was submitted with Password `pw-canary` and User `user-canary`
- **THEN** `document.body.innerHTML` contains neither, except in the `value` of the User input

### Requirement: Upload a CSV

"Upload CSV" SHALL open a `dialog` of that name with a required `FileDrop` "File", a required "Name" (prefilled from the file name, `readable-names`; hint "Defaults to the file name."), the currency select "Show money values in", "Upload" and "Cancel". No "Key" field; a `Notice` only for an error. The file field hint SHALL be: "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it."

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

`#/sources/<id>` SHALL load `GET /api/v1/sources/<id>`, `GET /api/v1/sources/<id>/schema` and `GET /api/v1/settings` and show the heading with the source name, a "Back to sources" link, and the tables of the source. Page layout and table column widths follow #855 and #854 (`app-navigation`, `data-table`); this requirement does not set them.

- **Table headings.** A CSV source has one table and SHALL show no heading above it (the table keeps a visually hidden name for assistive technology). Every other source (PostgreSQL and MySQL alike) SHALL show one heading per table with the table's name, and SHALL mark a `view` with the plain word "view" after the name, in `text-subtle` at the heading's size (not a `Badge`: it is a fact about the table, not a state); a `table` has no mark.
- **Columns.** Each table SHALL have the columns "Column", "Hide from model", "Type" and, only while sample values are shown, "Sample values", in this order, with one `ColumnRow` (`settings-components`) per column. The "Nullable" column and any "not null" marker SHALL NOT exist (the model still gets `nullable`; CSV tables have no `NOT NULL` and Postgres views are always nullable, so the schema says nothing there). "Type" is the logical type (`number`, `text`, `boolean`, `date`, `timestamp`, `other`) in the mono style, `text-muted`.
- **Hide from model, admin.** For an `admin` the second column is headed "Hide from model" and each row has a `Switch` (accessible name "Hide <column> from model"): on means the column is hidden from the model. Toggling it SHALL call `PUT /api/v1/settings` as "Hiding a column from View data" below says. A click on the row outside the switch toggles nothing, and a `ColumnRow` has no hover.
- **Hide from model, editor and viewer.** The column is headed "Hidden from model", there is no switch, and only a hidden row shows a label, "Hidden".
- **A hidden row** has a muted column name and, in place of its sample values, the word "Hidden".
- **Hidden by the built-in pattern** (`hiddenBy` `pattern`, always on): an admin sees the switch on and disabled; an editor or viewer sees the label "Always hidden". The reason "Always hidden: the name looks like a password, token or card number." shows in the "Sample values" cell; while sample values are off it shows in a `Tooltip` on the label (on the disabled switch's wrapper for an admin, which also describes the switch for assistive technology).
- **Show sample values.** A compact `Switch` "Show sample values" (default off) SHALL sit above the tables for an `admin` and an `editor`, and SHALL NOT be shown to a `viewer`. It requests the schema again with `samples=3` and adds the column "Sample values" with up to 3 values (long text cut at 40 characters with an ellipsis), written with `, ` between them, except that a value with white space at either end, a run of two or more white-space characters, or a non-breaking space SHALL be shown in quotes in the monospace style (`\"Kyiv \"`, so that `"Kyiv ", kyiv, lviv` no longer reads as a typo) and every other value as before; with it off the request carries no `samples` parameter. When `includeSamples` of `GET /api/v1/settings` is false it SHALL be off and disabled, with a hint beside it: for an admin "Turn on Sample values in Data & privacy to see them here." ("Data & privacy" is a link to `#/settings/data-privacy`), for an editor "Sample values are off on this server. An admin can turn them on in Data & privacy." The old text "Shown to editors and administrators, and only while "Send sample values" is on in Settings; hidden columns never show values." is gone.
- If `truncated` is true the note "The list is cut: the source has more tables than are shown." SHALL show. A `404 source_not_found` shows the screen of `app-navigation` "The not-found screens" for a source: the heading "Can’t open this source" and the button "Go to sources"; a `502` shows `role="alert"` "The data source could not be reached." with "Try again".

**Hiding a column from View data.** Turning a switch on SHALL call `PUT /api/v1/settings` with the saved `{ includeSamples, categoryValues, qualitySignals }` and `redactColumns` extended with `<table>.<column>` (unless already in it); turning it off SHALL send `redactColumns` without the entries `<column>`, `<table>.<column>` and `*.<column>`. The switch shows its new state at once. On `200` the schema is requested again (with the same `samples`) and the row takes its state from it. On failure the switch goes back and a second row with `colspan` over all columns, starting at the column name, runs under the failed row with the error line of `SettingsRow` (circle-alert, `status-error`): "The setting was not saved and is unchanged. Use the switch to try again." (a `400`: "The setting was not saved and is unchanged."); it works with or without the "Sample values" column. While the retry runs the line goes away; on success nothing shows. A toggle made while a save is in flight is ignored. No call writes to the source: the list is a Paneloom setting.

#### Scenario: Tables

- **GIVEN** the schema answer is `SCHEMA` for a CSV source and an admin
- **WHEN** `go("#/sources/s1")`
- **THEN** the heading "CRM" shows, there is no heading above the table, the header reads "Column", "Hide from model", "Type", the rows `id` `number` and `stage` `text` show with a switch each, there is no "Nullable" column, and the schema call had no `samples` parameter

#### Scenario: Samples

- **GIVEN** `includeSamples` is true
- **WHEN** the user ticks "Show sample values"
- **THEN** a call with `samples=3` is made and the column "Sample values" appears with the values of the answer

#### Scenario: Samples are off in Settings

- **GIVEN** `includeSamples` is false
- **THEN** "Show sample values" is off and disabled, an admin reads "Turn on Sample values in Data & privacy to see them here." with a link, an editor reads "Sample values are off on this server. An admin can turn them on in Data & privacy.", and a viewer sees no switch and no hint

#### Scenario: A viewer

- **GIVEN** a `viewer` session and a schema with `email` hidden by the setting
- **WHEN** `go("#/sources/s1")`
- **THEN** the tables show with the header "Hidden from model", no switch and no "Show sample values" switch, and only the `email` row has the label "Hidden"

#### Scenario: Hide a column

- **GIVEN** an admin and `redactColumns` `[]`
- **WHEN** the admin turns the switch of `leads.email` on
- **THEN** the call body has `redactColumns: ["leads.email"]`, the schema is requested again, and the row has a muted name and "Hidden" in place of its sample values

#### Scenario: Show a column again

- **GIVEN** `redactColumns` is `["email", "leads.email"]`
- **WHEN** the admin turns the switch of `leads.email` off
- **THEN** the call body has `redactColumns: []`

#### Scenario: A click on the row

- **WHEN** an admin clicks the name or a sample value of a row
- **THEN** no call is made and the switch does not change

#### Scenario: Hidden by the pattern

- **GIVEN** a column `card_type` that the built-in pattern hides
- **THEN** an admin sees its switch on and disabled, an editor sees "Always hidden", and with sample values shown the cell reads "Always hidden: the name looks like a password, token or card number."; with them off the same text is in a tooltip on the label

#### Scenario: A failed save

- **GIVEN** the `PUT` answers `500`
- **WHEN** an admin turns the switch of `country` on
- **THEN** the switch is back off and a second row under it, starting at the column name, reads "The setting was not saved and is unchanged. Use the switch to try again." with the circle-alert icon, with or without the sample values column

#### Scenario: PostgreSQL headings

- **GIVEN** a PostgreSQL source with the table `orders` and the view `orders_daily`
- **THEN** a heading "orders" and a heading "orders_daily" followed by "view" in `text-subtle` show, and the `orders` heading has no mark

#### Scenario: MySQL headings

- **GIVEN** a MySQL source with the table `orders`
- **THEN** it shows the heading "orders" as a PostgreSQL source does

#### Scenario: Unreachable

- **GIVEN** the schema answers `502`
- **THEN** the alert "The data source could not be reached." and "Try again" are shown

#### Scenario: A value with a trailing space

- **GIVEN** `includeSamples` is true and the samples of `city` are `Kyiv `, `kyiv` and `lviv`
- **WHEN** the column "Sample values" shows them
- **THEN** the first is in quotes in the monospace style (`"Kyiv "`), the others are plain, and the cell does not read `Kyiv , kyiv, lviv`

### Requirement: The Connect form says when the role can change data, the list when it can create tables

When `POST /api/v1/sources` answers `422` `source_role_writable`, the Connect PostgreSQL form SHALL show the error Notice (`role="alert"`) "This database user can change data. Use a read-only role." instead of the sentence of `source_unreachable`. As for every failure, the entered values stay and the password field is cleared. When a source in the list has `warnings` with the code `role_can_create` (in the `201` that connected it, and in every later answer of the list, so also after the page is reloaded), the source's row SHALL show a warning `Notice` "This role can create tables in <schema>. Use a role that can only read." for as long as the list holds that source.

#### Scenario: A writable role

- **GIVEN** `API` answers `422` `{ "error": "source_role_writable" }`
- **WHEN** the form is submitted
- **THEN** the alert reads "This database user can change data. Use a read-only role." and the password field is empty

#### Scenario: A role that can create tables

- **GIVEN** `API` answers `201` with `warnings: [{ code: "role_can_create", schema: "crm" }]`
- **WHEN** the form is submitted
- **THEN** the row of the source shows "This role can create tables in crm. Use a role that can only read." in a warning Notice

#### Scenario: After a reload

- **GIVEN** `GET /api/v1/sources` answers a source with `warnings: [{ code: "role_can_create", schema: "crm" }]` and one without `warnings`, and no source was connected in this session
- **WHEN** the Sources screen is shown
- **THEN** the first row shows the warning Notice and the second does not

### Requirement: Test connection

"Test connection" SHALL check Host, Port, Database, User, Password and the CA certificate with the validation policy (a missing or invalid one shows its error, sends nothing and moves focus to the first invalid field; Name is not needed), and otherwise call `POST /api/v1/sources/test` with `{ type: "postgres", host, port, database, user, password }` and, only when set, `schema`, `sslmode` and `caCertificate` (as "Connect PostgreSQL" sends them). While the call runs both buttons SHALL be disabled, "Test connection" SHALL read "Testing..." and Cancel and Escape SHALL abort the call. The result SHALL be a Notice above the buttons, titled and worded as follows. On `200` with `tables` above 0: a success Notice (`role="status"`) "Connected" with "<user> can read <n> tables. Nothing was changed in the database." (<user> is the text of the User field; "1 table"; "at least <n> tables" when `truncated`); with `tables` 0: a warning Notice "Connected, but nothing to read" with "<user> can connect, but the schema has no tables or views it can read. Check the user's rights." On a failure: an error Notice (`role="alert"`) "Couldn’t connect" with the sentence of the reason ("Messages for a failed connection"). After a failure focus SHALL go to the field the reason points at and Password SHALL be emptied; after a success focus SHALL stay on "Test connection" and Password SHALL keep its value. The Notice SHALL be removed when any field changes (the SSL mode and the CA certificate included). A test SHALL NOT add a source to the list and SHALL NOT close the form.

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: Success

- **GIVEN** `API` answers `200 { ok: true, tables: 12 }`
- **WHEN** Host, Database, User `paneloom_reader` and Password are filled and the user presses "Test connection"
- **THEN** the call is `POST /api/v1/sources/test` with no `name` and no `currency`, a status Notice "Connected" says "paneloom_reader can read 12 tables. Nothing was changed in the database.", Password keeps its value, the list is unchanged and the form is open

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: What a test sends

- **WHEN** SSL mode "Verify full" is chosen, a PEM certificate is pasted and "Test connection" is pressed
- **THEN** the body has `sslmode: "verify-full"` and `caCertificate` and no `url`, `name`, `key` or `currency`

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: No tables

- **GIVEN** `API` answers `200 { ok: true, tables: 0 }`
- **THEN** the warning Notice "Connected, but nothing to read" is shown

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: Failure

- **GIVEN** `API` answers `422` with `reason` `database_missing`
- **THEN** the alert "Couldn’t connect" says "The server has no database with this name, or the user may not open it. Check the database name.", Password is empty and focus is on Database

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: Stale result

- **WHEN** a Notice is shown and the user edits Host
- **THEN** the Notice is gone

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: Empty form

- **WHEN** the user presses "Test connection" with Name filled and the other fields empty
- **THEN** no request is sent, Host, Database, User and Password show their errors, focus is on Host and the button was not disabled

When the answer carries `capabilities: { estimate: false }` (the query cost guard is on and the source cannot be estimated), the success Notice SHALL have a second line, its own paragraph, "The query cost guard is not available for this source." (the text is the app's). This is the only place that sentence appears: the Sources list does not show it. Without `capabilities` the Notice has no second line.

#### Scenario: Cancel during a test

- **GIVEN** a test that does not finish
- **WHEN** the user presses Escape
- **THEN** the request was aborted and the form closed with no error

#### Scenario: The cost guard line

- **GIVEN** the test answers `{ ok: true, tables: 3, capabilities: { estimate: false } }`
- **WHEN** "Test connection" is pressed
- **THEN** the status Notice "Connected" has the paragraph "u can read 3 tables. Nothing was changed in the database." and then the paragraph "The query cost guard is not available for this source."; and an answer without `capabilities` shows the first paragraph only

### Requirement: Messages for a failed connection

A failed "Test connection" or "Connect" SHALL show an error Notice (`role="alert"`) with the title "Couldn’t connect" (Connect too) and a sentence chosen by the `reason` of the `422` `source_unreachable` answer, and nothing else of the answer: `host_unreachable` "The server could not be reached. Check the host and the port, and that the database accepts connections from where Paneloom runs." (followed by " From inside Docker, localhost is the container, not your computer." when Host is `localhost`, `127.0.0.1` or `::1`), `auth_failed` "The user or password was refused. Check them and try again.", `database_missing` "The server has no database with this name, or the user may not open it. Check the database name.", `schema_missing` "The schema was not found, or the user cannot read it. Check the schema under Advanced and the user's rights.", `ssl_required` "The server requires an encrypted connection. Open Advanced and set SSL mode to Verify full.", `ssl_unsupported` "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network.", `certificate_untrusted` when the CA certificate field is empty or not shown "The server's certificate could not be verified. Paste its CA certificate under Advanced, or choose Encrypt without verifying if you trust the network.", `certificate_untrusted` when a CA certificate was sent "The server's certificate could not be verified with this CA certificate. Check that it is the one that signed the server's certificate, and that the host is the name in that certificate.", `ssl_failed` "The encrypted connection could not be set up. Check the SSL mode under Advanced and the server's certificate.", and `other`, an unknown reason or a `422` with none "The database did not accept the connection. Check the details and try again." A `429` SHALL show "Too many requests. Wait a moment and try again." and any other failure the generic message. Focus SHALL go to Host (`host_unreachable`), Password (`auth_failed`), Database (`database_missing`), Schema (`schema_missing`, with Advanced opened), the CA certificate (`certificate_untrusted`, with Advanced opened and the field shown) or SSL mode (`ssl_required`, `ssl_unsupported` and `ssl_failed`, with Advanced opened), and stay on the pressed button for `other`. No message SHALL contain a reason code, a status, the host, the port, any part of a certificate or a word of the driver.

#### Scenario: Every reason has a sentence

- **WHEN** every reason of `sources-api` is answered in turn
- **THEN** each shows its own sentence, none contains `_`, a three-digit number or the value typed in a field, and an unknown reason shows the sentence of `other`

#### Scenario: Advanced opens for its own fields

- **GIVEN** `reason` `schema_missing` and Advanced closed
- **WHEN** the user presses "Connect"
- **THEN** Advanced is open and focus is on Schema

#### Scenario: A server without encryption

- **GIVEN** `reason` `ssl_unsupported`, Advanced closed and SSL mode "Default"
- **WHEN** the user presses "Test connection"
- **THEN** the alert says "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network.", Advanced is open and focus is on SSL mode, whose options are "Default", "Verify full", "Encrypt without verifying" and "Disable"

#### Scenario: A certificate that is not trusted

- **GIVEN** `reason` `certificate_untrusted`, Advanced closed, SSL mode "Default" and an empty CA certificate
- **WHEN** the user presses "Test connection"
- **THEN** the alert says "The server's certificate could not be verified. Paste its CA certificate under Advanced, or choose Encrypt without verifying if you trust the network.", Advanced is open and focus is on "CA certificate"; and when a certificate was sent the alert is the sentence that names "this CA certificate"

#### Scenario: Choosing a mode

- **WHEN** the user chooses SSL mode "Disable" and presses "Connect", and then "Encrypt without verifying" and presses "Connect"
- **THEN** the calls carry `sslmode: "disable"` and `sslmode: "no-verify"`, and with "Default" the call carries no `sslmode`

#### Scenario: Localhost in Docker

- **GIVEN** Host `localhost` and `reason` `host_unreachable`
- **THEN** the sentence ends with "From inside Docker, localhost is the container, not your computer."

### Requirement: A new source is washed once, and focus is not a frame

When a source has just been added, its row SHALL take focus and SHALL be washed with `accent-wash` that fades out over a few seconds and then is gone (under reduced motion the wash is held and then removed without a fade). The row SHALL draw the focus outline only for `:focus-visible`, so a row that took focus after a click is not framed. The row SHALL NOT repeat "View data" in its "⋯" menu: the link in the row is the one place.

#### Scenario: A source was added

- **WHEN** a source is added
- **THEN** its row has the wash class until its animation ends, and the menu of a PostgreSQL source holds "Delete source" only

### Requirement: Create dashboard from a source

A source card SHALL have a secondary `s` (28 px) button with the `plus` icon labelled "Create dashboard", with the accessible name "Create dashboard on <name>", for the roles `editor` and `admin` (a viewer has none), at the bottom of the card. Pressing it SHALL go to `#/dashboards/new` and open a draft with this source chosen (`chat-panel`, "The source of a draft"); it SHALL store nothing and SHALL NOT change the remembered last used source. The page SHALL have no primary button of its own. A source just added SHALL show the button in its card at once and the app SHALL NOT navigate after adding: the person stays on Sources. Pressing the button sends no request, so it SHALL have no busy state or spinner (`app-navigation`, "New dashboard is created once").

#### Scenario: A source card

- **GIVEN** an editor and a source "CRM"
- **WHEN** the editor presses "Create dashboard on CRM"
- **THEN** the app goes to `#/dashboards/new`, the draft has "CRM" chosen, and no `POST /api/v1/dashboards` is sent

#### Scenario: Right after adding

- **WHEN** a source is connected or a CSV is uploaded
- **THEN** the dialog closes, the person is still on Sources, and the new card, washed with `accent-wash` once, shows "Create dashboard"

#### Scenario: A viewer

- **WHEN** a viewer opens Sources
- **THEN** no card has "Create dashboard"

### Requirement: The Connect dialog offers a database type

The Connect dialog (`role="dialog"`, built from the `Dialog` of the design system and the form components) SHALL offer the type of the database as its first control, a `SegmentedControl` with the visible label "Type" (its accessible name, so it starts with its visible text) and the options "PostgreSQL" and "MySQL or MariaDB", the one the person chose in the "Add source" menu selected (and "PostgreSQL" when the dialog is opened by any other way). The dialog's title SHALL follow the choice ("Connect PostgreSQL", "Connect MySQL or MariaDB") and the choice SHALL change nothing that the person has typed. With "MySQL or MariaDB" the dialog SHALL have the same fields and buttons as with PostgreSQL (Name with the key hint, Host and Port, Database, User, Password, the collapsed "Advanced" section with SSL mode, CA certificate and Currency, "Test connection", "Cancel", "Connect"), except: the Port field holds `3306` instead of `5432` (as long as the person has not typed a port; a typed port is kept when the type changes); there is no Schema field, and the Database field's hint reads "The database Paneloom reads. Its tables are the data source."; the SSL mode, the CA certificate, the reasons and their sentences, the Notice of a test and the focus rules are the same component with the same text. The request SHALL carry `type: "mysql"` and the fields, with no `schema` key. The dialog SHALL never show the server's text, the host or the URL, and the password field SHALL be cleared after a failed submit.

This requirement builds on the Connect dialog that is merged (`connect-postgres`, 2 of 2). The designer decided (18 Nov 2026) that the menu has one item per type and the dialog keeps the control, so the person can still change the type inside the dialog.

#### Scenario: Choosing a type

- **WHEN** the dialog is opened and "MySQL or MariaDB" is chosen after Name `Shop` and Host `db` were typed
- **THEN** the title is "Connect MySQL or MariaDB", Name and Host keep their values, the Port field holds `3306`, there is no Schema field in Advanced, and the control is reachable by keyboard before Name

#### Scenario: Opened from the menu

- **WHEN** the dialog is opened by the "Add source" item "MySQL or MariaDB", and again by "PostgreSQL"
- **THEN** the control "Type" is on "MySQL or MariaDB" with the title "Connect MySQL or MariaDB", and on "PostgreSQL" with the title "Connect PostgreSQL"

#### Scenario: Connect

- **WHEN** the person fills Name `Shop`, Host `db.example.com`, Database `shop`, User `reader`, a password and presses "Connect"
- **THEN** `POST /api/v1/sources` was called with `{ name: "Shop", type: "mysql", host: "db.example.com", port: 3306, database: "shop", user: "reader", password: "<typed>" }`, with no `key` and no `schema`, and the dialog closes and "Shop" is in the list

#### Scenario: Test connection

- **WHEN** "Test connection" is pressed
- **THEN** `POST /api/v1/sources/test` was called with `type: "mysql"` and the same fields, the Notice says "Connected" with the number of tables the account can read, or "Couldn’t connect" with the sentence of the reason, and no request stored a source

#### Scenario: The same sentences

- **WHEN** each of the nine reasons that PostgreSQL has comes back for a MySQL test
- **THEN** the Notice shows the sentence of that reason as the PostgreSQL dialog does, with no driver word, no code and no status

#### Scenario: An authentication plugin that is not supported

- **WHEN** the server answers `422` `source_unreachable` with `reason` `auth_unsupported` and `plugin` `client_ed25519`, and again with no `plugin`
- **THEN** the Notice (title "Couldn’t connect") reads "The server asks this user to sign in with client_ed25519, which Paneloom does not support. Use a user that signs in with a password (caching_sha2_password or mysql_native_password), or ask the database admin to switch this user to one." and, with no plugin, "The server asks this user to sign in in a way Paneloom does not support. Use a user that signs in with a password (caching_sha2_password or mysql_native_password), or ask the database admin to switch this user to one.", the plugin name is set as text and never as markup, focus goes to the User field, the password field is emptied, and no host, user or database appears in the Notice

#### Scenario: Every reason has a sentence

- **WHEN** the list of reasons of the server (ten) is compared with the messages of the app
- **THEN** each has a sentence and no sentence contains a code, a status or a driver word (a test keeps it so)

#### Scenario: A role that can change data

- **WHEN** the server answers `422` `source_role_writable`
- **THEN** the dialog shows "This database user can change data. Use a read-only role." and nothing is added to the list

#### Scenario: Secrets stay out of the DOM

- **WHEN** the form was submitted with the password `pw-canary` and the host `host-canary.invalid`
- **THEN** `document.body.innerHTML` contains neither after the submit, and the password field is empty after a failure

#### Scenario: Layout

- **WHEN** the dialog is shown with the MySQL choice at 480 px and at 320 px, in light and dark, with Advanced open and a long failure Notice
- **THEN** there is no horizontal scroll, every control is reachable by keyboard in document order, and the accessibility check of the design system finds no violation

### Requirement: The sources list names the type

The engine of a source SHALL be named in the first meta line of its row, not by a badge: "PostgreSQL", "MySQL" or "MariaDB" (the flavor for a `mysql` source) or "CSV", then the other segments of that line (for a CSV its rows and columns, then the currency when one is set; for a database the currency when one is set), joined by " · ". The row SHALL have no engine badge. The first-run page of "The empty Sources page" is not changed by this requirement: it shows two actions, "Connect database" and "Upload CSV file" for an admin, and "No sources yet" with the line "Ask an admin to connect a database or upload a CSV file." and no button for a person who is not an admin. A warning of the source (`role_can_create`) SHALL read "This role can create tables in <database>. Use a role that can only read." for a MySQL source, as for PostgreSQL with its schema name.

#### Scenario: The list

- **GIVEN** `GET /api/v1/sources` answers a PostgreSQL source, a MySQL source with `flavor` `mysql`, a MySQL source with `flavor` `mariadb` and a CSV source
- **WHEN** `#/sources` is opened
- **THEN** the first meta lines start with "PostgreSQL", "MySQL", "MariaDB" and "CSV", and no row has a badge

#### Scenario: A warning

- **GIVEN** the MariaDB source carries `warnings: [{ code: "role_can_create", schema: "shop" }]`
- **WHEN** `#/sources` is opened
- **THEN** its row shows "This role can create tables in shop. Use a role that can only read."

#### Scenario: First run

- **GIVEN** `GET /api/v1/sources` answers `{ "sources": [] }`
- **WHEN** `#/sources` is opened by an admin, and by an editor
- **THEN** the admin sees "Connect database" and "Upload CSV file" side by side (and no "Add source" in the header), and the editor sees "No sources yet" and no button

### Requirement: The list says when the cost guard is not available for a source

A row of the sources list SHALL NOT show a note about the query cost guard, whatever `capabilities` its source has. The sentence "The query cost guard is not available for this source." SHALL appear only in Connect, as its own line of the Test connection success Notice (see "Test connection"). A row keeps the role warning, if any, as "A source card" says.

#### Scenario: No note on the card

- **GIVEN** `GET /api/v1/sources` answers a source with `capabilities: { estimate: false }`
- **WHEN** `#/sources` is opened
- **THEN** its card shows no Notice and the page has no text "The query cost guard is not available for this source."

### Requirement: A source card

Each source SHALL be a card with `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding and `space-4` between its rows, at least 200 px high. Its top row SHALL show a 32 px type tile (`surface-sunken`, `radius-control`, a 16 px `icon-muted` icon of the source's type: `file-text` for a CSV, `database` for PostgreSQL) in place of a text badge, and at the right the ⋯ menu button, visible on hover and on focus within the card (always where there is no hover). The tile's icon and the type's label ("CSV", "PostgreSQL") SHALL come from one map from the source type, so that a new type is one entry. Under the row it SHALL show the name in `title` (one line, an ellipsis) and two lines in `label` and `text-subtle`: for a CSV "CSV · <rows> rows · <columns> columns · <currency>" (thousands separated by a comma; the currency segment only when one is set) and for a database "<type> · <currency>" with no table count; then "Uploaded <time>" for a CSV or "Connected <time>" for a database, followed by " · Used in <n> dashboards" ("Used in 1 dashboard"; "Not used yet" for none), the count being the source's `dashboardCount` from `GET /api/v1/sources` (the number of dashboards whose `sourceId` is the source's, however many there are); the page makes no request to `GET /api/v1/dashboards`. While the name is being edited the ⋯ menu button stays visible, as on hover. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" of `app-navigation` says (`border-strong` and `shadow-popover` on hover, `focus-ring-canvas` on focus), and it SHALL NOT tilt. The name SHALL be a link to `#/sources/<id>` with the accessible name "View data of <name>", stretched over the card so that a click anywhere that is not a control opens View data; there SHALL be no separate "View data" link. The ⋯ menu SHALL be present for an admin only, named "Actions for <name>", and hold, in order, "Rename", "Currency…", "Replace file" (a CSV only), "Access…" (only for a person's session, `GET /session` `actor.kind` `user`: the access screens do not appear in `token` mode), a divider and "Delete source" (danger tone). "Rename" SHALL edit the name in place as "Renaming a source in place" says. "Access…" SHALL open the source access dialog of `access-screens`. <time> SHALL be written as "Relative time" of `app-navigation` says. A warning of the connection (`role_can_create`) SHALL stay in the card as a `warning` Notice under the meta lines. The card SHALL carry no Create dashboard button of its own except as "Create dashboard from a source" says.

#### Scenario: A CSV card

- **GIVEN** a CSV source "Shop orders" with 3808 rows, 15 columns, currency UAH, uploaded today, used by 2 dashboards
- **THEN** the card shows the file tile, "Shop orders", "CSV · 3,808 rows · 15 columns · UAH" and "Uploaded now · Used in 2 dashboards"

#### Scenario: A database card

- **GIVEN** a PostgreSQL source "Sales CRM", currency USD, connected 3 days ago, used by 1 dashboard
- **THEN** the card shows the database tile, "PostgreSQL · USD" and "Connected 3 days ago · Used in 1 dashboard", and no table count

#### Scenario: More than a page of dashboards

- **GIVEN** a source whose `dashboardCount` is 201
- **THEN** its second line ends with "Used in 201 dashboards"

#### Scenario: Not used

- **GIVEN** a source no dashboard uses
- **THEN** its second line ends with "Not used yet"

#### Scenario: A click

- **WHEN** the person clicks the card outside its buttons
- **THEN** the app goes to `#/sources/<id>`; clicking the ⋯ or Create dashboard does not

#### Scenario: The menu

- **WHEN** an admin signed in with OIDC opens "Actions for Shop orders" of a CSV source
- **THEN** it holds Rename, Currency…, Replace file, Access…, a divider and Delete source; for a PostgreSQL source it holds Rename, Currency…, Access…, a divider and Delete source (Figma 589:21670 light, 589:21841 dark); a non-admin has no ⋯

#### Scenario: Token mode

- **WHEN** the static token (`admin`) opens the menu of a PostgreSQL source
- **THEN** it holds Rename, Currency…, a divider and Delete source, and no Access…

#### Scenario: A new type

- **WHEN** the type map gets one more entry
- **THEN** a source of that type shows its tile and label without another change to the card

#### Scenario: Hover

- **WHEN** the pointer is over a source card
- **THEN** the card has `border-strong` and `shadow-popover`, and no transform

### Requirement: Add source

For an admin the Sources page SHALL show one action, the first item of the toolbar row at its left, on the inset line (`app-navigation` "List page layout"), a secondary `m` button "Add source" with the `plus` icon before the label and the `chevron-down` icon after it, while there is at least one source. It SHALL open a menu of three items in this order, each with a 16 px leading icon in `icon-muted`: "CSV file" (`file-text`), "PostgreSQL" (`database`) and "MySQL or MariaDB" (`database`). "CSV file" SHALL open the Upload CSV form (title "Upload CSV"); "PostgreSQL" and "MySQL or MariaDB" SHALL open the Connect form with that type already chosen ("The Connect dialog offers a database type"). The buttons of the first-run state are unchanged. Neither an editor nor a viewer SHALL see the action.

#### Scenario: Add a CSV

- **WHEN** an admin presses "Add source" and chooses "CSV file"
- **THEN** the Upload CSV form opens

#### Scenario: The menu

- **WHEN** an admin opens "Add source"
- **THEN** the button shows the plus before and the chevron after "Add source", the menu holds "CSV file", "PostgreSQL" and "MySQL or MariaDB" in that order, and each item has its icon before the label

#### Scenario: A database type

- **WHEN** an admin chooses "MySQL or MariaDB"
- **THEN** the dialog "Connect MySQL or MariaDB" opens with the control "Type" on "MySQL or MariaDB"; choosing "PostgreSQL" opens "Connect PostgreSQL" with the control on "PostgreSQL"

#### Scenario: Not an admin

- **WHEN** an editor opens Sources
- **THEN** there is no "Add source"

### Requirement: The empty Sources page

With no source, an admin's Sources page SHALL show the `EmptyState` of "Empty pages" (`app-navigation`) with the illustration `paneloom-04` (Figma `EmptyState page=sources`). The state SHALL have:

- the heading "Add your data";
- the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.";
- two visible buttons side by side, `space-6` (24 px) apart, not a menu: a primary "Connect Postgres", which opens the Connect dialog with PostgreSQL chosen, and a secondary "Upload CSV", which opens the Upload CSV form. The dialog titles stay "Connect PostgreSQL" and "Upload CSV".

The toolbar row and "Add source" are not shown. There is no animated logo, no mark and no tile in the state.

A person who is not an admin (an editor or a viewer) SHALL see the `EmptyState` with the illustration `paneloom-02`, the heading "No sources yet", the line "Ask an admin to connect a database or upload a CSV file." and no button.

#### Scenario: An admin

- **GIVEN** no source and an admin
- **THEN** the state shows `paneloom-04`, "Add your data", the line, and "Connect Postgres" and "Upload CSV" side by side 24 px apart, with no tile, no animated logo and no "Add source"

#### Scenario: The two actions

- **WHEN** an admin presses "Connect Postgres", and later "Upload CSV"
- **THEN** the dialog "Connect PostgreSQL" opens, and the dialog "Upload CSV" opens; no menu is shown

#### Scenario: Not an admin

- **GIVEN** no source and an editor
- **THEN** the state shows `paneloom-02`, "No sources yet", "Ask an admin to connect a database or upload a CSV file." and no button, and the page has no animated logo and no tile

#### Scenario: The mark takes the icon's place

- **GIVEN** no source and an admin
- **THEN** there is no mark any more: `document.querySelectorAll("#paneloom-p").length` is 0, there is no 48 px tile, and the bottom of the illustration is 24 px above the heading

### Requirement: Replace the file of a CSV source

"Replace file" in the ⋯ menu of a CSV source (admin only, see `source-delete-cascade`, "Source row menu") SHALL start a flow of two dialogs, both the `Dialog` of the design system (`dialog-notice`) (Figma `PTD-Components`, page Dashboards & Sources: step 1 `861-10042`, step 2 with nothing broken `861-10312`, with broken widgets `861-10552`, the dark screens to the right of the light ones; designer issue #883): step 1 `type="upload"` (a `dialog`) and step 2 `type="confirm"` (an `alertdialog`, 480 px wide). Each has the "Close" button in its header and a `DialogFooter` (the main action last, on the right). This requirement says what the dialogs hold; their frame, spacing, motion, colours, close rules and initial focus are those of the Dialog component (Escape closes both; a click on the scrim closes the confirm, and closes the upload dialog while no file is chosen, its `dirty` being "a file is chosen"). The number of dashboards N and the widgets come from the `dashboards` of the preview; every number SHALL be written with thousands grouped by a comma ("4,112"), singular for 1 ("1 row", "1 column", "1 widget").

**Step 1, choose the file.** The title SHALL read `Replace the file of “<source name>”` (curly quotes). Above the field, one paragraph: when N is above 0, "Upload a newer version of this data. The dashboards, alerts and reports stay and read the new file. Keep the column names the same."; when N is 0, "Upload a newer version of this data." Under it one `FileDrop` in a `FormField` labelled "CSV file" with the limits hint ("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."), accepting `.csv`, `.tsv`, `text/csv` and `text/tab-separated-values`, with the same client checks and messages as the upload (one file, a `.csv` or `.tsv` name or a CSV or TSV type, not empty, at most 52428800 bytes). N is the number of dashboards of the source; step 1 SHALL read it from `dashboardCount` of the source (`GET /api/v1/sources`), so it needs no request of its own. The footer SHALL hold "Cancel" and "Replace file", the second `disabled` in this step (a chosen file is checked at once and leads to step 2, as before). Focus SHALL start on the file button. Choosing or dropping an accepted file SHALL call `POST /api/v1/sources/<id>/csv/preview` at once (`Content-Type: text/csv`, `x-paneloom-filename` the file name, the file as the body) and put the zone in its `uploading` state (its Cancel aborts the request and returns the zone to `selected`, status "Upload cancelled."). A failure of the file (`413`, `415`, `422`) SHALL be the error of the zone with the messages of the upload's table, and a failure of the server (`503`, `403`, `429`, no answer, another status) an `error` `Notice` in the dialog, with the file kept so the person can choose another or try again; no message holds a code. A `404` SHALL close the flow and remove the source from the list (it is gone).

**Step 2, confirm.** When the preview succeeds the first dialog SHALL close and the second SHALL open, titled `Replace the file of “<source name>”?`. Its body SHALL be, in this order, inside the dialog's description:

1. The new file: the `file-text` icon, the file name (`title` weight, one line, an ellipsis) and under it, in `label` and `text-subtle`, "<rows> rows (now <previousRows>) · <columns> columns (now <old columns>)". "(now …)" is written only for a number that changes; the new column count is `kept + retyped + added`, the old one `kept + retyped + removed`; with nothing changed the line is "<rows> rows · <columns> columns".
2. When `affected` is 0, one paragraph: "All N dashboards on this source will keep working." (3 or more), "Both dashboards on this source will keep working." (2), "The dashboard on this source will keep working." (1) or "No dashboard uses this source yet." (0). There is no list of dashboards.
3. When `affected` is above 0, a `warning` `Notice` titled "<n> widgets will stop working" ("1 widget will stop working") with the text "Columns they use are missing or have another type in the new file. You can edit the widgets afterwards.", and under it the affected widgets grouped by dashboard: the dashboard title in bold and, under it, one row per widget: a 16 px `icon-muted` icon of the widget's type (`type` of the preview; the same type-to-icon map as the scope chip of `chat-panel`), the widget's title, and the reason in `text-subtle`. The reason SHALL be `No “<column>” column` for a column that is `missing` and `“<column>” is <to> in the new file, it was <from>` for `type_changed` (<to> and <from> are `number`, `text`, `boolean`, `date` or `timestamp`, read from `columns.retyped` of the preview; written "a number" where the type is `number`, as in "was a number", and "text", "a yes/no value", "a date", "a timestamp" likewise), several columns of one widget joined by "; ". Dashboards without an affected widget are not listed. The list scrolls inside the dialog past 240 px (it takes keyboard focus when it scrolls, `aria-label` "Widgets that will stop working"); at most 100 widget rows show, then "and M more", the count exact.
4. Always last, one line: "The current data will be deleted. This can't be undone."

The footer SHALL hold, in this order: "Choose another file" (`ghost`, at the left; it goes back to step 1 with no request and no file chosen), "Cancel" (secondary) and the main button: "Replace file" (primary) when `affected` is 0, "Replace file anyway" (`danger`) when it is above 0. Focus SHALL start on "Cancel" in both cases. The main button SHALL call `PUT /api/v1/sources/<id>/csv?affected=<N>` where N is the `affected` of the preview, with `Content-Type: text/csv`, the header `x-paneloom-filename` and the same file as the body. While the request runs the main button SHALL be disabled and read "Replacing…" and "Cancel" and "Choose another file" SHALL be disabled; the Close button, Escape and the scrim SHALL do nothing (the screen's `onClose` ignores them while the request runs), and a visually hidden `role="status"` region SHALL say "Replacing the file." On `200` the dialog SHALL close, the list item SHALL show the new "<n> rows, <m> columns", focus SHALL return to the ⋯ button of the row and the page SHALL show the Notice of "The result of a replacement stays on the Sources page". On `409` `widgets_affected` the dialog SHALL show the `preview` of the answer in place of the old one (the Notice, the list and the main button follow it) with a `warning` `Notice` above the footer "The affected widgets changed. Check the list and confirm again." and nothing is replaced. On `409` `source_changed` the flow SHALL go back to step 1 with an `error` `Notice` "The file of this source was replaced while you were reading this. Choose the file again." On `413`, `415` and `422` it SHALL go back to step 1 with the error of the zone (the file may have changed on disk). On `404` it SHALL close and remove the source from the list. On any other failure an `error` `Notice` in the dialog SHALL say what happened in plain words ("Only an admin can replace a file." for `403`; the upload's texts for `429`, `503` and no answer), and the dialog stays so the person can try again or cancel. Cancel, Close, Escape and the scrim (when no request is running) SHALL end the flow with no further request and return focus to the ⋯ button.

#### Scenario: Open the flow

- **GIVEN** a CSV source "paneloom_shop_orders" with 2 dashboards and an admin
- **WHEN** the admin opens its ⋯ menu and chooses "Replace file"
- **THEN** a dialog named `Replace the file of “paneloom_shop_orders”` opens with the text "Upload a newer version of this data. The dashboards, alerts and reports stay and read the new file. Keep the column names the same.", the file zone labelled "CSV file" with the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.", the buttons "Cancel" and a disabled "Replace file" and a Close button, and focus is on the zone's "Choose file" button; for a source with no dashboard the text is only "Upload a newer version of this data."

#### Scenario: Analysing

- **WHEN** `orders.tsv` is chosen
- **THEN** `POST /api/v1/sources/<id>/csv/preview` is called with `content-type: text/csv`, `x-paneloom-filename: orders.tsv` and the file, the zone shows "Uploading orders.tsv" with its Cancel, "Replace file" stays disabled, and no `PUT` is made

#### Scenario: The confirm dialog with two dashboards

- **GIVEN** the source has the dashboards "Shop sales" and "Delivery time by city", the file `orders.csv` has 4,112 rows and 14 columns, the source had 3,808 rows and 15 columns, and the preview answers `affected` `0`
- **WHEN** the preview succeeds
- **THEN** an alert dialog named `Replace the file of “paneloom_shop_orders”?`, 480 px wide, is open with the `file-text` icon, "orders.csv" and "4,112 rows (now 3,808) · 14 columns (now 15)", the text "Both dashboards on this source will keep working.", no list of dashboards, no list of widgets, the line "The current data will be deleted. This can't be undone.", the buttons "Choose another file", "Cancel" and a primary "Replace file", a Close button, and focus is on "Cancel"

#### Scenario: One dashboard

- **GIVEN** the source has one dashboard, "Shop sales"
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "The dashboard on this source will keep working." and there is no list

#### Scenario: More than two dashboards

- **GIVEN** the source has five dashboards
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "All 5 dashboards on this source will keep working." and there is no list

#### Scenario: No dashboard

- **GIVEN** the source has no dashboard
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "No dashboard uses this source yet.", and the button is still the primary "Replace file"

#### Scenario: Affected widgets are named before the confirm

- **GIVEN** the preview answers 3 affected widgets of "Shop sales": "Revenue by region" (a `BarChart`) with `delivery_days` missing, "Orders by status" (a `BarChart`) with `amount` retyped from `number` to `text`, and "Revenue" (a `KpiCard`) with `delivery_days` missing
- **WHEN** the confirm dialog opens
- **THEN** a `warning` `Notice` titled "3 widgets will stop working" says "Columns they use are missing or have another type in the new file. You can edit the widgets afterwards.", under it "Shop sales" in bold and three rows each with the icon of its type, the title, and "No “delivery_days” column", "“amount” is text in the new file, it was a number" and "No “delivery_days” column"; the main button is a `danger` button "Replace file anyway", focus is on "Cancel", the line "The current data will be deleted. This can't be undone." is last, and the Notice and the list are in the dialog's description; with one affected widget the title is "1 widget will stop working"

#### Scenario: A long list of widgets

- **GIVEN** the preview answers 130 affected widgets
- **THEN** the list scrolls inside the dialog past 240 px, shows 100 rows and then "and 30 more", and the Notice title says "130 widgets will stop working"

#### Scenario: Choose another file

- **WHEN** the person presses "Choose another file" at step 2
- **THEN** step 1 shows with no file chosen and no request was made

#### Scenario: Confirm

- **GIVEN** the preview answered `affected` `2`
- **WHEN** the person presses "Replace file anyway"
- **THEN** the call is `PUT /api/v1/sources/<id>/csv?affected=2` with `content-type: text/csv`, the file name header and the file, the button is disabled and reads "Replacing…", Cancel is disabled, Escape does nothing, and on `200` the dialog closes, the row shows the new counts, the Sources page shows the Notice of the result and focus is on the ⋯ button of the row

#### Scenario: The affected widgets changed

- **GIVEN** the `PUT` answers `409` `widgets_affected` with a `preview` of 3 affected widgets
- **THEN** the dialog shows the 3 widgets and a `warning` `Notice` "The affected widgets changed. Check the list and confirm again.", and the data is not replaced

#### Scenario: A failure of the file at the second step

- **GIVEN** the `PUT` answers `422` `csv_invalid` with `reason` `csv_malformed` and `row` 5
- **THEN** the flow is back at step 1 with the zone showing the message for row 5, and no code is shown

#### Scenario: Cancel

- **WHEN** the person presses "Cancel", Close, or Escape in either dialog while no request runs
- **THEN** the flow ends, no `PUT` was made, and focus is on the ⋯ button of that row

#### Scenario: A file the checks refuse

- **WHEN** `report.pdf` is dropped in step 1
- **THEN** the zone shows "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV." and no request is made

#### Scenario: Not for everyone and not for PostgreSQL

- **WHEN** an editor views the sources, and an admin opens the menu of a PostgreSQL source
- **THEN** the editor sees no ⋯ menu and the PostgreSQL source's menu has no "Replace file"

#### Scenario: Accessibility

- **WHEN** both dialogs are read by role and checked by the `a11y` job
- **THEN** the first is a `dialog` and the second an `alertdialog`, each named by its title, the Close button is named "Close", the list takes keyboard focus when it scrolls, the status of the request is announced, Tab stays inside the dialog, the danger button is distinguished by its text and not by colour alone, and the page has no violation in either theme

#### Scenario: Layout

- **WHEN** the confirm dialog with 130 affected widgets is shown at 360 px and at 1280 px, in both themes
- **THEN** it has no horizontal scroll, the buttons stay visible without scrolling the page, the list scrolls inside the dialog, and on a phone the dialog is full width with 16 px margins

### Requirement: The result of a replacement stays on the Sources page

After a replacement succeeds (`200`) the Sources page SHALL show a `Notice` in the toolbar row, after the "Add source" button and the count, under them on a narrow window, at most 720 px wide. It replaces the `role="status"` paragraph the flow showed before. The Notice SHALL be `role="status"` and be one of:

- nothing broke (`changes.widgetsAffected` is 0): a `success` `Notice` with the text "Replaced the file of <source name>. <rows> rows, <columns> columns.";
- widgets broke: a `warning` `Notice` titled "File replaced. <n> widgets stopped working" ("1 widget stopped working"), with the text "Open a dashboard to fix them:" and under it one line per dashboard of the `dashboards` of the `200`: `<dashboard title>: <widget titles, joined by ", ">` ("Shop sales: Revenue, Revenue by category"). The dashboard's title SHALL be a link to `#/dashboards/<id>?widget=<widgetId>` where `widgetId` is the first affected widget of that dashboard (`canvas`, "A link can open a dashboard at a widget"). The lines scroll inside the Notice past 240 px.

The Notice SHALL have no close button. The success Notice SHALL be gone when the person leaves the Sources page; the warning Notice SHALL stay while the person goes to a dashboard and comes back (its state lives above the screen, in memory), until a reload, as its links are what the person comes back for. Either SHALL be replaced by the result of the next replacement. It holds no file name and no column name. It is shown to the admin who replaced the file only (this is the only person who can replace).

#### Scenario: Nothing broke

- **WHEN** the replacement of "Shop orders" ends with 4,112 rows and 15 columns and `widgetsAffected` 0
- **THEN** the page shows the success Notice "Replaced the file of Shop orders. 4,112 rows, 15 columns."

#### Scenario: Widgets broke

- **GIVEN** the `200` lists "Shop sales" with the widgets "Revenue" and "Revenue by category", and "Delivery time" with one widget
- **THEN** the page shows a warning Notice titled "File replaced. 3 widgets stopped working", the text "Open a dashboard to fix them:" and the lines "Shop sales: Revenue, Revenue by category" and "Delivery time: <its widget>", each dashboard name a link to its dashboard with `?widget=` the first broken widget

#### Scenario: A link opens at the widget

- **WHEN** the person follows the link of "Shop sales"
- **THEN** the dashboard opens, scrolls to "Revenue" and holds the peek on it for about 1 s

#### Scenario: Back from a dashboard

- **GIVEN** the warning Notice is shown
- **WHEN** the person returns to the Sources page by Back or by the Sources link
- **THEN** the Notice is still shown; after a reload it is not

#### Scenario: The success Notice goes with the page

- **GIVEN** the success Notice is shown
- **WHEN** the person goes to another page and comes back to Sources
- **THEN** the Notice is not shown, and neither Notice has a close button

#### Scenario: Narrow window

- **WHEN** the window is 360 px wide
- **THEN** the Notice is under the "Add source" button, as wide as the page allows, with no horizontal scroll

### Requirement: The Value rules list

`#/sources/<id>` SHALL show, under the tables and only when the source has a rule, a section “Value rules” with every rule of the rules list, grouped by column (heading: table and column; for CSV the column only). A rule with `active: false` SHALL be greyed (`text-muted`), marked “column not in the file” (CSV) or “column not in the source”, and have only `Remove rule` in its ⋯ menu. A viewer SHALL see no button and no menu. A Choices row opens it at its column. Nothing writes to the source.

#### Scenario: Two columns

- **GIVEN** one rule on `city` and two on `status`
- **THEN** two groups, `city` with a table of one row and `status` of two, each row with its spellings and counts, and `Edit name` and a ⋯ menu for an editor

#### Scenario: A rule whose column is gone

- **GIVEN** a rule on `city` and a file with no `city`
- **THEN** the row is greyed, reads “column not in the file”, and its ⋯ menu holds only `Remove rule`

#### Scenario: Remove

- **WHEN** an editor picks `Remove rule` in the ⋯ menu and then presses `Remove rule` in the dialog
- **THEN** a `DELETE` is sent, the row is gone, and the widgets that used the rule change on their next run

#### Scenario: No rule

- **WHEN** the source has no rule
- **THEN** the section is not shown

#### Scenario: A viewer

- **WHEN** a viewer opens the source page
- **THEN** the list shows with no `Edit name` and no ⋯ menu

### Requirement: Renaming a source in place

"Rename" in a source card's ⋯ menu (issue #1080; Figma `SourceCard` `state=renaming`) SHALL turn the name into a text input, as the Rename of a dashboard card does: focused, with the current name selected, the accessible name "Source name", `maxLength` 80, in the place of the name link, so a click in it does not open View data. The ⋯ SHALL stay visible while it has focus.

#### Scenario: Open the input

- **WHEN** an admin chooses "Rename" in the ⋯ menu of the card "sales_Q3"
- **THEN** the name is an input holding "sales_Q3" with all of it selected and focused, the ⋯ is visible, and the card does not open View data on a click in the input

#### Scenario: Not an admin

- **WHEN** an editor or a viewer looks at a source card
- **THEN** it has no ⋯ menu and no Rename

### Requirement: The source name input

The input SHALL be `size-control-s` high with `space-2` padding, a 1 px `border-control`, `radius-control`, `surface-default`, the `title` text style and `focus-ring-surface` when focused, the look of the dashboard card's rename input.

#### Scenario: The input's look

- **WHEN** the input is shown and focused
- **THEN** it is `size-control-s` high with `space-2` padding, a 1 px `border-control`, `radius-control`, `surface-default`, the `title` text style and `focus-ring-surface`, and the card's ⋯ button is visible

### Requirement: Keys of the source name input

Enter SHALL save, and so SHALL leaving the field, once; Escape SHALL cancel and restore the previous name; focus SHALL return to the name link after either. An Enter or Escape that ends an IME composition is neither. An empty, blank or unchanged name (after trimming) SHALL send nothing.

#### Scenario: Enter saves

- **WHEN** the admin types "Sales Q4" and presses Enter
- **THEN** one `PATCH` with `{ name: "Sales Q4" }` is sent, the card shows "Sales Q4" and focus is on its name link

#### Scenario: Leaving the field saves

- **WHEN** the admin changes the text and clicks elsewhere
- **THEN** one `PATCH` is sent (not two) and the card shows the new name

#### Scenario: Escape cancels

- **WHEN** the admin types a new text and presses Escape
- **THEN** no request is sent, the card shows "sales_Q3" and focus is on the name link

#### Scenario: Empty or unchanged

- **WHEN** the admin clears the field, or types spaces, or leaves the same name, and presses Enter
- **THEN** no request is sent and the previous name stays

### Requirement: Saving a source's name

A changed name SHALL be sent as one `PATCH /api/v1/sources/:id` with `{ name }` (trimmed); the input is disabled meanwhile and the card shows the answer's name. A failure keeps the previous name and shows "The name could not be saved. It is unchanged." in an `error` Notice. Names need not be unique; the card never says a name is taken.

#### Scenario: A failed save

- **GIVEN** `PATCH /api/v1/sources/:id` answers 500
- **WHEN** the admin renames the card and presses Enter
- **THEN** the card shows the previous name and the Notice "The name could not be saved. It is unchanged."

#### Scenario: Same name twice

- **GIVEN** a source "Shop orders"
- **WHEN** another is renamed to "Shop orders"
- **THEN** the save succeeds and both cards read "Shop orders"

### Requirement: A new source name shows everywhere

The new name SHALL show wherever the source's name is shown, without a reload: the card and its "View data of <name>" and "Actions for <name>" names, the meta line of a dashboard card, the Source filter of Dashboards, the source select of Ask AI and the text of Copy for AI (`copy-for-ai`). A screen that cached the list of sources SHALL read it again when it is shown.

#### Scenario: Everywhere the name shows

- **GIVEN** a source "sales_Q3" used by a dashboard
- **WHEN** it is renamed to "Sales Q4"
- **THEN** the Sources card, the dashboard's meta line, the Source filter and the Ask AI source select show "Sales Q4", and Copy for AI names the source "Sales Q4"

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

### Requirement: The name field shows a refused name

When saving a rule's name is answered `409` `name_taken`, the Value rules list SHALL keep the field open with the typed text and show under the row: “<name>” is already a value here. Choose another name, or merge them. “merge them” opens step 2 of the merge dialog with that value picked. The line goes when the text changes. The app makes no check of its own.

#### Scenario: Refused

- **GIVEN** rules `email` and `in_app`
- **WHEN** an editor saves “email” as the name of `in_app`
- **THEN** the line is under the row, the chart still shows both channels, and “merge them” opens “Merge “in_app” and “email”?”

### Requirement: Rules that share a name are marked

Each active rule of a column whose name is exactly that of another active rule of the column SHALL show: Same name as another rule. Their rows are counted together. The rules are not changed.

#### Scenario: Two rules named email

- **GIVEN** two rules named `email` stored before this change
- **THEN** both rows show the mark

### Requirement: The Value rules table

Under the heading a muted `body` line SHALL read “Spellings that count as one value in every dashboard on this source. The file doesn’t change.” (“source” for a database). Each column’s rules SHALL be a page-style table 700 px wide, scrolling sideways in a narrower window: Name 160 px, actions 160 px (224 with Undo merge), Spellings the rest. One row per rule; Spellings lists each spelling with its row count, separated by " · ", wrapping; an invisible difference is quoted in monospace.

#### Scenario: Spellings

- **GIVEN** a rule of `free` (8,111 rows) and `Free` (33 rows)
- **THEN** the cell reads “free 8,111 · Free 33”

#### Scenario: A wide window

- **WHEN** the page is wider than 700 px
- **THEN** the table stays 700 px wide, before and after a merge

### Requirement: The actions of a Value rules row

For an `editor` or `admin` a row SHALL show one button, `Edit name`, and a ⋯ menu button named “Actions for <name>”. The menu holds `Remove rule` (danger tone); other changes add their items above it. An inactive rule has no `Edit name`. No `Remove` button is in the row.

#### Scenario: Open the menu

- **WHEN** an editor opens the ⋯ menu of the rule `email`
- **THEN** it holds `Remove rule` and nothing has been sent

### Requirement: Editing a name in the Value rules table

`Edit name` SHALL open a field in the Name cell, named “Name shown on charts” for assistive technology only, with `Save` and `Cancel` in the actions cell; `Save` is a `PATCH`, `Escape` cancels and `Enter` saves. A failed save or removal SHALL show "The change was not saved. Try again." in that rule's row.

#### Scenario: Edit in place

- **WHEN** an editor presses `Edit name`
- **THEN** the field is in the Name cell, focused, and `Save` and `Cancel` are in the actions cell

### Requirement: Removing rules asks first

`Remove rule` in a row's menu and `Undo` in Choices SHALL send nothing until confirmed in a dialog with `Cancel` (focused) and one danger button. One rule: title “Remove the rule “<name>”?”, button `Remove rule`. `Undo` of two or more rules: title “Separate all <g> groups in “<column>”?”, button `Separate`; confirming removes every rule of the column.

#### Scenario: Remove one rule

- **WHEN** an editor picks `Remove rule` for the rule `email`
- **THEN** the dialog “Remove the rule “email”?” opens and no `DELETE` has been sent

#### Scenario: Undo of six groups

- **WHEN** an editor presses `Undo` in Choices on `channel` with six rules
- **THEN** the dialog “Separate all 6 groups in “channel”?” opens, and `Cancel` leaves all six

#### Scenario: Undo of one rule

- **WHEN** an editor presses `Undo` on a row of one rule `email`
- **THEN** the dialog of `Remove rule` for `email` opens

### Requirement: What the removal dialog says

For one rule the text SHALL be “<spellings> will show as separate values again.” (quoted, at most 5, then "and N more"; one spelling: “… will show again as stored.”). For several groups: “They will show as separate values again.” Then, when `dashboards` > 0, “The numbers will change in <n> dashboard(s).”, then “Your file stays as it is.” (CSV) or “Your database stays as it is.”. An inactive rule shows only the last sentence.

#### Scenario: Two spellings in two dashboards

- **GIVEN** a CSV source and the rule `email` of `email` and `email `, read by 2 dashboards
- **THEN** the text reads “email” and “email ” will show as separate values again. The numbers will change in 2 dashboards. Your file stays as it is.

#### Scenario: No dashboard

- **GIVEN** a rule whose column no dashboard reads
- **THEN** the sentence about dashboards is left out

### Requirement: The meta line of a CSV source page

The page of a CSV source SHALL have the meta line “CSV file · <rows> rows · <columns> columns · Uploaded <time>”, with the currency before “Uploaded” when one is set. <time> is written as “Relative time” of `app-navigation` says, with the full date and time in its `title`. After a replacement it is “Updated <time>” (“Updated after a replacement”).

#### Scenario: A CSV

- **WHEN** a CSV of 120 rows and 4 columns, uploaded on 12 Dec, is opened on 27 Dec
- **THEN** the meta reads “CSV file · 120 rows · 4 columns · Uploaded 12 Dec”

### Requirement: The Excluded rows list

With a `leave_out` rule `#/sources/<id>` SHALL show “Excluded rows” under “Value rules”: a muted `body` line “Dashboards on this source calculate without these rows. The rows stay in the file.” (“source” for a database), then a table, one row per rule: Column (190 px), Excluded (180; “Value of <value>” or “Dated after today”), Rows (80), Excluded by (180; “<name> · <date>”, muted) and, for an `editor` or `admin`, a `ghost` `Include again` (140). An inactive rule is greyed.

#### Scenario: A viewer

- **WHEN** a viewer opens the source page
- **THEN** the table shows with no `Include again`

### Requirement: Include again asks first

`Include again` SHALL send nothing until confirmed in a dialog: title “Include <n> <noun> dated after today again?” (for a value, “Include <n> <noun> with <column> of <value> again?”), text “The numbers will change in <k> dashboard(s). Your file stays as it is.” (“database” for a database; no first sentence with none), buttons `Cancel` and `Include again`.

#### Scenario: Include again

- **GIVEN** 3 future tickets excluded, read by 2 dashboards
- **WHEN** an editor presses `Include again`
- **THEN** the title reads “Include 3 tickets dated after today again?” and nothing is sent before the confirmation

#### Scenario: Confirmed

- **WHEN** the editor confirms
- **THEN** the row goes and widgets count the rows on their next run

### Requirement: Merge with on a value rule

Each active rule SHALL have, for an editor or admin, `Merge with…` in its ⋯ menu, then a divider, then `Remove rule`. It opens one 440 px dialog of two steps. Nothing changes before `Merge`; `Cancel` and closing the dialog send no change.

#### Scenario: The menu

- **WHEN** an editor opens the ⋯ menu of a rule
- **THEN** it holds `Merge with…`, a divider and `Remove rule`

### Requirement: Step 1 of the merge dialog picks values

Step 1, titled “Merge “<name>” with…”, SHALL hold a focused search field and the other values of the column as `FilterOption` rows with a checkbox and the row count, largest first. A search keeps the picks; with no match it reads “No values match “<search>”.”. Footer: “<n> selected” at the left, `Cancel` and `Continue` at the right; `Continue` is disabled with nothing picked. When the dialog takes the window's width less 16 px margins, “<n> selected” is on its own line above the buttons.

#### Scenario: A search keeps the picks

- **GIVEN** two values picked
- **WHEN** the person types a search that hides them
- **THEN** the footer still reads “2 selected”

#### Scenario: Nothing found

- **WHEN** the person types “xyz” and no value matches
- **THEN** the dialog reads “No values match “xyz”.”

#### Scenario: A narrow window

- **WHEN** step 1 is shown in a 400 px window with two values picked
- **THEN** the dialog is 368 px wide and “2 selected” is above `Cancel` and `Continue`

### Requirement: Step 2 of the merge dialog shows the merge

Step 2, titled “Merge <n> values?” (“Merge “<a>” and “<b>”?” for two), SHALL list every value with its spellings and counts, largest first, then the field “Name shown on charts” with the name of the largest, then the effect line. Footer: `Back` at the left, `Cancel` and `Merge` at the right. `Back` keeps the picks. A list too long for the window scrolls; the field and footer stay.

#### Scenario: Back

- **WHEN** the person presses `Back`
- **THEN** step 1 shows with the same values picked

### Requirement: The effect line of a merge

The line SHALL read “<rows> rows will count as one value. The numbers will change in <n> dashboard(s). Your file stays as it is.”, `<rows>` the sum over all values, digits grouped. A database source says “database” for “file”. With no dashboard the middle sentence is left out.

#### Scenario: Two dashboards

- **WHEN** the values hold 6,939 rows of a CSV column read by 2 dashboards
- **THEN** the line reads “6,939 rows will count as one value. The numbers will change in 2 dashboards. Your file stays as it is.”

### Requirement: A merged row shows what was merged

After `Merge` the list SHALL show one row. For a rule with `merged`, its Spellings cell has the spellings of the largest value on the first line, and each other value on its own line: “Merged with <spellings with counts>”, separated by “ · ”. An invisible difference is quoted.

#### Scenario: Merged values

- **GIVEN** `email` merged with a value of `in_app` 1,343 rows and “in_app ” 6
- **THEN** its second line reads “Merged with in_app 1,343 · “in_app ” 6”

### Requirement: Undo merge on a value rule

A rule with `canUndo` SHALL show, for an editor or admin, a button `Undo merge` before `Edit name`. It undoes the latest merge as a whole; the list shows the restored rules, with the row's error line when the call fails. The button and the “Merged with” lines stay while the merge can be undone.

#### Scenario: Undo merge

- **WHEN** an editor presses `Undo merge`
- **THEN** the earlier rules are listed again

#### Scenario: A spelling was added

- **WHEN** the chat adds a spelling to a merged rule
- **THEN** it has no `Undo merge` and no “Merged with” line

### Requirement: A pattern-hidden reason is in the samples cell

While a source has a column hidden by the built-in pattern, View data SHALL show the "Sample values" column with samples on or off, and that row's cell SHALL hold the reason on one line with an ellipsis and the full text in its tooltip, in place of the tooltip on the switch.

#### Scenario: Samples off

- **WHEN** a source has a `card_type` column and samples are off
- **THEN** its "Sample values" cell shows the reason on one line

### Requirement: A just-added source card

The card of the source just added on this visit SHALL leave out " · Not used yet". On every source card "Create dashboard" SHALL follow the meta by `space-4`, in place of being held at the bottom of the card.

#### Scenario: After an upload

- **WHEN** a person adds a CSV
- **THEN** its card reads "Uploaded just now"

### Requirement: Replace confirm texts

In the confirm dialog of "Replace file" the file name SHALL be in `body-strong`, and the last line SHALL read "The current data will be deleted. This can’t be undone." with a curly apostrophe.

#### Scenario: The dialog

- **WHEN** a preview is shown
- **THEN** the file name is `body-strong` and the last line has ’

### Requirement: The replacement result comes first

The result of a replacement SHALL be the first item of the Sources toolbar row, before "Add source" and the count, centred with them, and on its own line above them below 640 px (Figma 861:10823).

#### Scenario: A broken widget

- **WHEN** a replacement stops a widget
- **THEN** the warning is left of "Add source"

### Requirement: The ⋯ menu of a source page

For an `admin` the page `#/sources/<id>` SHALL have in its header the ⋯ menu of that source's card (“A source card”, “Activity in the source card menu”): one component, so the same name, items, order, dialogs and rules for role, type and session. Rename edits the title in place as on the card. Every change shows on the page without a reload. After Delete source the app SHALL go to `#/sources`. Nobody else has the button.

#### Scenario: A CSV source

- **WHEN** an admin signed in with OIDC opens the ⋯ of a CSV source's page
- **THEN** it holds Rename, Currency…, Replace file, Access…, Activity, a divider and Delete source

#### Scenario: A database, token mode

- **WHEN** the static token opens the ⋯ of a PostgreSQL source's page
- **THEN** it has no Replace file and no Access…

#### Scenario: Not an admin

- **WHEN** an editor or a viewer opens the page
- **THEN** there is no ⋯ button

#### Scenario: Delete

- **WHEN** an admin confirms Delete source
- **THEN** the Sources page shows without that source

### Requirement: Replace file on the source page

When Replace file was started on the source page, the page SHALL stay open and read the source, its columns, value rules and excluded rows again. The Notice of “The result of a replacement stays on the Sources page” SHALL show first under the header, with the same texts and links: the success one until the person leaves the page, the warning one as on Sources.

#### Scenario: Nothing broke

- **WHEN** a replacement from the source page succeeds and breaks no widget
- **THEN** the page shows the new columns, “Updated just now” and the success Notice, and the address is unchanged

### Requirement: Updated after a replacement

A CSV source whose file was replaced SHALL read “Updated <time>” in place of “Uploaded <time>”, with the time of the last replacement (`replacedAt`), on its card and in the meta line of its page. Before a replacement it reads “Uploaded <time>”. A rename or a change of currency or access does not count. This replaces “Uploaded” of “A source card” for such a source.

#### Scenario: Replaced 2 hours ago

- **GIVEN** a CSV uploaded on 12 Dec and replaced 2 hours ago
- **THEN** the card reads “Updated 2 h ago · Used in 2 dashboards” and the page's meta line ends “Updated 2 h ago”

#### Scenario: Never replaced

- **GIVEN** a CSV renamed today and never replaced
- **THEN** it still reads “Uploaded”

### Requirement: Pinned actions on the source page

When the table of Value rules or Excluded rows is wider than its frame it SHALL scroll sideways inside it, columns keeping their widths, with the actions column, header cell included, pinned at the right edge. A pinned cell SHALL have an opaque fill, its row's own, and a 1 px `border-default` line at its left while the table scrolls. Every other column SHALL be reachable by scrolling.

#### Scenario: Excluded rows at 400 px

- **WHEN** an editor opens the page in a 400 px window and scrolls the table to its end
- **THEN** “Excluded by” is whole beside “Include again”, and no text shows through the pinned cell at any position

#### Scenario: Value rules at 400 px

- **WHEN** the page is shown in a 400 px window
- **THEN** `Edit name` and ⋯ of every row are visible on one line at the right edge and work, and the page itself does not scroll sideways
