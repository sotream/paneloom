## MODIFIED Requirements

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
