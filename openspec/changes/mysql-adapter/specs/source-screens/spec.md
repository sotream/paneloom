## ADDED Requirements

### Requirement: The Connect dialog offers a database type

The Connect dialog (`role="dialog"`, built from the `Dialog` of the design system and the form components) SHALL offer the type of the database as its first control, a `SegmentedControl` named "Database type" with the options "PostgreSQL" and "MySQL or MariaDB", the first selected. The dialog's title SHALL follow the choice ("Connect PostgreSQL", "Connect MySQL or MariaDB") and the choice SHALL change nothing that the person has typed. With "MySQL or MariaDB" the dialog SHALL have the same fields and buttons as with PostgreSQL (Name with the key hint, Host and Port, Database, User, Password, the collapsed "Advanced" section with SSL mode, CA certificate and Currency, "Test connection", "Cancel", "Connect"), except: the Port field holds `3306` instead of `5432` (as long as the person has not typed a port; a typed port is kept when the type changes); there is no Schema field, and the Database field's hint reads "The database Paneloom reads. Its tables are the data source."; the SSL mode, the CA certificate, the reasons and their sentences, the Notice of a test and the focus rules are the same component with the same text. The request SHALL carry `type: "mysql"` and the fields, with no `schema` key. The dialog SHALL never show the server's text, the host or the URL, and the password field SHALL be cleared after a failed submit.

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

A row of the sources list SHALL show a badge with "PostgreSQL", "MySQL" or "MariaDB" (the flavor for a `mysql` source), "CSV" for a CSV source. The first-run text SHALL read "No data source yet. Connect a database or upload a CSV file to start." and the page action "Connect database" (it opens the dialog above). A warning of the source (`role_can_create`) SHALL read "This role can create tables in <database>. Use a role that can only read." for a MySQL source, as for PostgreSQL with its schema name.

#### Scenario: The list

- **GIVEN** `GET /api/v1/sources` answers a PostgreSQL source, a MySQL source with `flavor` `mysql`, a MySQL source with `flavor` `mariadb` and a CSV source
- **WHEN** `#/sources` is opened
- **THEN** the badges read "PostgreSQL", "MySQL", "MariaDB" and "CSV"

#### Scenario: A warning

- **GIVEN** the MariaDB source carries `warnings: [{ code: "role_can_create", schema: "shop" }]`
- **WHEN** `#/sources` is opened
- **THEN** its row shows "This role can create tables in shop. Use a role that can only read."

#### Scenario: First run

- **GIVEN** `GET /api/v1/sources` answers `{ "sources": [] }`
- **WHEN** `#/sources` is opened
- **THEN** the first-run text and the actions "Connect database" and "Upload CSV" are shown (an admin) and the first sentence names no database product

### Requirement: The list says when the cost guard is not available for a source

A row of the sources list whose source has `capabilities: { estimate: false }` SHALL show a small `info` Notice without a title, "The query cost guard is not available for this source.", in the place of the role warning, with `role="status"`. A row whose source has no `capabilities` SHALL show none. When a source has both the warning and this notice, both SHALL be shown, the warning first. The text SHALL come from the app, not from the server.

#### Scenario: The note

- **GIVEN** `GET /api/v1/sources` answers a MariaDB source with `capabilities: { estimate: false }` and a PostgreSQL source with none
- **WHEN** `#/sources` is opened
- **THEN** the MariaDB row shows "The query cost guard is not available for this source." as a status Notice and the PostgreSQL row shows none

#### Scenario: Both

- **GIVEN** a source with `warnings: [{ code: "role_can_create", schema: "shop" }]` and `capabilities: { estimate: false }`
- **WHEN** `#/sources` is opened
- **THEN** its row shows the role warning and then the cost guard note
