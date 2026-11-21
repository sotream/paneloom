## MODIFIED Requirements

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with the file drop zone `FileDrop` labelled "CSV file" (`accept=".csv,.tsv,text/csv,text/tab-separated-values"`, required, hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."), "Name" (required, prefilled with a human name made from the file name: the extension is dropped, runs of `_`, `-` and `.` become one space and the first letter is a capital, so `ariel_product_metrics.csv` is "Ariel product metrics"; with the hint of "Name" in "Connect PostgreSQL", the key shown as there), the currency select (labelled "Show money values in", see "An admin sets a source's currency"), an `info` `Notice` "The file is stored in this server's sandbox database. Formulas are not run." and the buttons "Upload" and "Cancel". "Upload" SHALL NOT be disabled by missing values, only while a request is in flight; on submit with no file the zone shows "Choose a CSV file to upload." and focus goes to it, with an empty Name shown as in "Connect PostgreSQL". There SHALL be no "Key" field. Submitting SHALL call `POST /api/v1/sources/csv?name=<name>` (value URL-encoded; `currency` only when chosen; no `key`, so the server derives it) with `Content-Type: text/csv`, the header `x-paneloom-filename` (the file name; also for a `.tsv` file, the server finds the separator itself) and the file as the body, put the zone in its uploading state (the file name, an indeterminate progress bar and a button "Cancel" that aborts the request), and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. A failure SHALL be shown with the message and the advice of the table in the design of `form-components` (what is wrong and how to fix it, never a code): a problem of the file is the error of the zone; a `400` that names `/name` is the error of Name; a problem of the server is a `role="alert"` `Notice` at the top of the form.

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

### Requirement: The Connect dialog offers a database type

The Connect dialog (`role="dialog"`, built from the `Dialog` of the design system and the form components) SHALL offer the type of the database as its first control, a `SegmentedControl` with the visible label "Type" (its accessible name, so it starts with its visible text) and the options "PostgreSQL" and "MySQL or MariaDB", the first selected. The dialog's title SHALL follow the choice ("Connect PostgreSQL", "Connect MySQL or MariaDB") and the choice SHALL change nothing that the person has typed. With "MySQL or MariaDB" the dialog SHALL have the same fields and buttons as with PostgreSQL (Name with the key hint, Host and Port, Database, User, Password, the collapsed "Advanced" section with SSL mode, CA certificate and Currency, "Test connection", "Cancel", "Connect"), except: the Port field holds `3306` instead of `5432` (as long as the person has not typed a port; a typed port is kept when the type changes); there is no Schema field, and the Database field's hint reads "The database Paneloom reads. Its tables are the data source."; the SSL mode, the CA certificate, the reasons and their sentences, the Notice of a test and the focus rules are the same component with the same text. The request SHALL carry `type: "mysql"` and the fields, with no `schema` key. The dialog SHALL never show the server's text, the host or the URL, and the password field SHALL be cleared after a failed submit.

This requirement builds on the Connect dialog that is merged (`connect-postgres`, 2 of 2). If the designer decides on a second button instead of a control, the same content and requests SHALL hold under the title the button opens.

#### Scenario: Choosing a type

- **WHEN** the dialog is opened and "MySQL or MariaDB" is chosen after Name `Shop` and Host `db` were typed
- **THEN** the title is "Connect MySQL or MariaDB", Name and Host keep their values, the Port field holds `3306`, there is no Schema field in Advanced, and the control is reachable by keyboard before Name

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
- **THEN** the Notice (title "Couldn’t connect") reads "The server asks for the authentication plugin client_ed25519, which Paneloom does not support. Use caching_sha2_password (MySQL) or mysql_native_password (MariaDB) for this user." and, with no plugin, "The server asks for an authentication plugin that Paneloom does not support. Use caching_sha2_password (MySQL) or mysql_native_password (MariaDB) for this user.", the plugin name is set as text and never as markup, focus goes to the User field, the password field is emptied, and no host, user or database appears in the Notice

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
