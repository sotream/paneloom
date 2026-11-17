## MODIFIED Requirements

### Requirement: Connect PostgreSQL

"Connect PostgreSQL" SHALL open a form (`role="dialog"`, name "Connect PostgreSQL") built from the form components of `form-components`, with the fields "Name" (required, hint "Shown in Sources and in the chat." and, once Name is not empty, the same hint followed by " Key: <key>", where <key> is `deriveSourceKey` of `@paneloom/catalog` applied to the name and to the keys of the sources the page has loaded), "Host" and "Port" on one row (Host required, Port 96 px wide, a number field with the value `5432`), "Database" (required), "User" (required, hint "Use a read-only role. Paneloom only reads data.") and "Password" (required, a `PasswordField`: `type="password"` while masked, `autocomplete="off"`, with the button "Show password" / "Hide password"). Below them SHALL be a section "Advanced", a disclosure that is closed when the form opens, holding "Schema" (optional, hint "Defaults to public."), "SSL mode" (a select with "Default", "Disable", "Require" and "Verify full", "Default" selected, hint "Default is Require, and Disable for localhost. Disable sends the password without encryption.") and the currency select. The buttons SHALL be "Test connection" (the ghost button, left of the others), "Cancel" and "Connect". There SHALL be no "Key" field, no "Connection URL" field and no `CREATE ROLE` statement. The Connection URL stays in the API for scripts and is not in the app. "Connect" and "Test connection" SHALL NOT be disabled by missing or invalid values, only while a request is in flight. Validation SHALL follow "Validation timing" of `form-components`; an empty Name, Host, Database, User or Password shows "Enter a name for this source.", "Enter the host name or IP address of the database server.", "Enter the name of the database.", "Enter the database user." or "Enter the password of this user." on submit; a Host that holds `://`, a space, `/`, `@`, `?` or `#`, or a `:` and is not an IPv6 address shows "Enter only the host name or IP address, without postgres://, a port or a path." when it loses focus; a Port that is not an integer from 1 to 65535 shows "Enter a port number from 1 to 65535."; on submit with an invalid field no call is made and focus goes to the first invalid field. Submitting a valid form SHALL call `POST /api/v1/sources` with `{ name, type: "postgres", host, port, database, user, password }` and, only when set, `schema`, `sslmode` (`disable`, `require` or `verify-full`; "Default" sends none) and `currency`; it SHALL send no `key` and no `url`, so the server derives the key. On `201` it SHALL close the form, add the source to the list and set focus on the new item. A failure SHALL be shown as "Messages for a failed connection" says. A `400` with an issue path `/host`, `/port`, `/database`, `/user`, `/password`, `/schema` or `/name` SHALL be the error of that field (with the sentences above, or "Enter a schema name of up to 63 characters." and "The database name cannot contain / ? # ; : @ & = + $ or a comma."), with focus on it and Advanced open when the field is inside it; a `429` the fixed sentence of the app; other failures the generic message. After a failure the entered values stay, except Password, which is emptied and reports nothing until the next submit. The password SHALL never be shown after submit, in a message or in the DOM outside its input.

#### Scenario: Connect

- **WHEN** the user opens the form, fills Name `CRM`, Host `db.internal`, Database `crm`, User `reader`, Password `pw` and presses "Connect"
- **THEN** `POST /api/v1/sources` was called with `{ name: "CRM", type: "postgres", host: "db.internal", port: 5432, database: "crm", user: "reader", password: "pw" }`, with no `key`, `url`, `schema`, `sslmode` or `currency`, the form closes, and "CRM" is in the list

#### Scenario: Advanced

- **WHEN** the form opens, and then the user opens "Advanced", types Schema `sales`, chooses SSL mode "Require" and the currency `EUR`, and connects
- **THEN** the section was closed at first, and the call also carries `schema: "sales"`, `sslmode: "require"` and `currency: "EUR"`

#### Scenario: The key hint

- **WHEN** the user types `Shop orders` in Name, and a loaded source has the key `shop_orders`
- **THEN** the hint under Name reads "Shown in Sources and in the chat. Key: shop_orders_2", and with Name empty it reads "Shown in Sources and in the chat."

#### Scenario: No fields for the old form

- **WHEN** the form is read by role
- **THEN** there is no textbox named "Key" or "Connection URL", the textboxes "Name", "Host", "Port", "Database", "User" and "Password" have `aria-required="true"`, and "Schema (optional)" is inside the "Advanced" section

#### Scenario: Validation

- **WHEN** Host is `postgres://db` and the user leaves the field
- **THEN** the Host field shows "Enter only the host name or IP address, without postgres://, a port or a path." in place of its hint, and "Connect" is not disabled; pressing it sends no request and puts focus on Host

#### Scenario: A failure

- **GIVEN** `API` answers `422` with `reason` `auth_failed`
- **WHEN** the user presses "Connect"
- **THEN** a Notice above the buttons says "The user or password was refused. Check them and try again.", the other fields keep their values, Password is empty and has focus

#### Scenario: Secret stays out of the DOM

- **WHEN** the form was submitted with Password `pw-canary` and User `user-canary`
- **THEN** `document.body.innerHTML` contains neither, except in the `value` of the User input

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with the file drop zone `FileDrop` labelled "CSV file" (`accept=".csv,text/csv"`, required, hint "One .csv file, up to 50 MB, 1,000,000 rows and 200 columns."), "Name" (required, prefilled from the file name without extension, with the hint of "Name" in "Connect PostgreSQL", the key shown as there), the currency select, the buttons "Upload" and "Cancel", and the text "The file is stored in this server's sandbox database. Formulas are not run." "Upload" SHALL NOT be disabled by missing values, only while a request is in flight; on submit with no file the zone shows "Choose a CSV file to upload." and focus goes to it, with an empty Name shown as in "Connect PostgreSQL". There SHALL be no "Key" field. Submitting SHALL call `POST /api/v1/sources/csv?name=<name>` (value URL-encoded; `currency` only when chosen; no `key`, so the server derives it) with `Content-Type: text/csv`, the header `x-paneloom-filename` (the file name) and the file as the body, put the zone in its uploading state (the file name, an indeterminate progress bar and a button "Cancel" that aborts the request), and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. A failure SHALL be shown with the message and the advice of the table in the design of `form-components` (what is wrong and how to fix it, never a code): a problem of the file is the error of the zone; a `400` that names `/name` is the error of Name; a problem of the server is a `role="alert"` `Notice` at the top of the form.

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?name=sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

#### Scenario: No key field

- **WHEN** the user picks `Shop orders.csv`
- **THEN** Name is `Shop orders`, the hint under it ends with "Key: shop_orders", and there is no textbox named "Key"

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

### Requirement: Test connection

"Test connection" SHALL check Host, Port, Database, User and Password with the validation policy (a missing or invalid one shows its error, sends nothing and moves focus to the first invalid field; Name is not needed), and otherwise call `POST /api/v1/sources/test` with `{ type: "postgres", host, port, database, user, password }` and, only when set, `schema` and `sslmode`. While the call runs both buttons SHALL be disabled, "Test connection" SHALL read "Testing..." and Cancel and Escape SHALL abort the call. The result SHALL be a Notice above the buttons, titled and worded as follows. On `200` with `tables` above 0: a success Notice (`role="status"`) "Connected" with "<user> can read <n> tables. Nothing was changed in the database." (<user> is the text of the User field; "1 table"; "at least <n> tables" when `truncated`); with `tables` 0: a warning Notice "Connected, but nothing to read" with "<user> can connect, but the schema has no tables or views it can read. Check the user's rights." On a failure: an error Notice (`role="alert"`) "Couldn’t connect" with the sentence of the reason ("Messages for a failed connection"). After a failure focus SHALL go to the field the reason points at and Password SHALL be emptied; after a success focus SHALL stay on "Test connection" and Password SHALL keep its value. The Notice SHALL be removed when any field changes. A test SHALL NOT add a source to the list and SHALL NOT close the form.

#### Scenario: Success

- **GIVEN** `API` answers `200 { ok: true, tables: 12 }`
- **WHEN** Host, Database, User `paneloom_reader` and Password are filled and the user presses "Test connection"
- **THEN** the call is `POST /api/v1/sources/test` with no `name` and no `currency`, a status Notice "Connected" says "paneloom_reader can read 12 tables. Nothing was changed in the database.", Password keeps its value, the list is unchanged and the form is open

#### Scenario: No tables

- **GIVEN** `API` answers `200 { ok: true, tables: 0 }`
- **THEN** the warning Notice "Connected, but nothing to read" is shown

#### Scenario: Failure

- **GIVEN** `API` answers `422` with `reason` `database_missing`
- **THEN** the alert "Couldn’t connect" says "The server has no database with this name, or the user may not open it. Check the database name.", Password is empty and focus is on Database

#### Scenario: Stale result

- **WHEN** a Notice is shown and the user edits Host
- **THEN** the Notice is gone

#### Scenario: Empty form

- **WHEN** the user presses "Test connection" with Name filled and the other fields empty
- **THEN** no request is sent, Host, Database, User and Password show their errors, focus is on Host and the button was not disabled

#### Scenario: Cancel during a test

- **GIVEN** a test that does not finish
- **WHEN** the user presses Escape
- **THEN** the request was aborted and the form closed with no error

### Requirement: Messages for a failed connection

A failed "Test connection" or "Connect" SHALL show an error Notice (`role="alert"`) with the title "Couldn’t connect" (Connect too) and a sentence chosen by the `reason` of the `422` `source_unreachable` answer, and nothing else of the answer: `host_unreachable` "The server could not be reached. Check the host and the port, and that the database accepts connections from where Paneloom runs." (followed by " From inside Docker, localhost is the container, not your computer." when Host is `localhost`, `127.0.0.1` or `::1`), `auth_failed` "The user or password was refused. Check them and try again.", `database_missing` "The server has no database with this name, or the user may not open it. Check the database name.", `schema_missing` "The schema was not found, or the user cannot read it. Check the schema under Advanced and the user's rights.", `ssl_required` "The server requires an encrypted connection. Open Advanced and set SSL mode to Require.", `ssl_unsupported` "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network.", `ssl_failed` "The encrypted connection could not be set up. Check the SSL mode under Advanced and the server's certificate.", and `other`, an unknown reason or a `422` with none "The database did not accept the connection. Check the details and try again." A `429` SHALL show "Too many requests. Wait a moment and try again." and any other failure the generic message. Focus SHALL go to Host (`host_unreachable`), Password (`auth_failed`), Database (`database_missing`), Schema (`schema_missing`, with Advanced opened) or SSL mode (`ssl_required`, `ssl_unsupported` and `ssl_failed`, with Advanced opened), and stay on the pressed button for `other`. No message SHALL contain a reason code, a status, the host, the port or a word of the driver.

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
- **THEN** the alert says "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network.", Advanced is open and focus is on SSL mode, whose options are "Default", "Disable", "Require" and "Verify full"

#### Scenario: Choosing Disable

- **WHEN** the user chooses SSL mode "Disable" and presses "Connect"
- **THEN** the call carries `sslmode: "disable"`, and with "Default" it carries no `sslmode`

#### Scenario: Localhost in Docker

- **GIVEN** Host `localhost` and `reason` `host_unreachable`
- **THEN** the sentence ends with "From inside Docker, localhost is the container, not your computer."
