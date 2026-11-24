## MODIFIED Requirements

### Requirement: Add source

For an admin the Sources page SHALL show one page action, a secondary `m` button "Add source" with the `plus` icon before the label and the `chevron-down` icon after it, while there is at least one source. It SHALL open a menu of three items in this order, each with a 16 px leading icon in `icon-muted`: "CSV file" (`file-text`), "PostgreSQL" (`database`) and "MySQL or MariaDB" (`database`). "CSV file" SHALL open the Upload CSV form (title "Upload CSV"); "PostgreSQL" and "MySQL or MariaDB" SHALL open the Connect form with that type already chosen ("The Connect dialog offers a database type"). The buttons of the first-run state are unchanged. Neither an editor nor a viewer SHALL see the action.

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

With no source the Sources page SHALL show the animated logo of "First-run logo" and the `EmptyState` of "Empty pages" without its tile (the logo takes the place of the `database` tile; both are never shown together): the heading "Add your data", the line "Upload a CSV or connect PostgreSQL. Paneloom only reads it: nothing is changed in your database." and, for an admin, a primary "Upload CSV" button and a secondary "Connect PostgreSQL" button; the page action "Add source" is not shown. A person who is not an admin (an editor or a viewer) SHALL see the logo, the heading "No sources yet" and the line "Ask an admin to connect a database or upload a CSV file." and no button.

#### Scenario: An admin

- **GIVEN** no source and an admin
- **THEN** the state shows the animated logo, "Add your data", the line, "Upload CSV" and "Connect PostgreSQL", no `database` tile and no "Add source" in the header

#### Scenario: Not an admin

- **GIVEN** no source and an editor
- **THEN** the state shows the animated logo, "No sources yet", "Ask an admin to connect a database or upload a CSV file." and no button

### Requirement: The Connect dialog offers a database type

The Connect dialog (`role="dialog"`, built from the `Dialog` of the design system and the form components) SHALL offer the type of the database as its first control, a `SegmentedControl` with the visible label and the accessible name "Type" and the options "PostgreSQL" and "MySQL or MariaDB", the one the person chose in the "Add source" menu selected (and "PostgreSQL" when the dialog is opened by any other way). The dialog's title SHALL follow the choice ("Connect PostgreSQL", "Connect MySQL or MariaDB") and the choice SHALL change nothing that the person has typed. With "MySQL or MariaDB" the dialog SHALL have the same fields and buttons as with PostgreSQL (Name with the key hint, Host and Port, Database, User, Password, the collapsed "Advanced" section with SSL mode, CA certificate and Currency, "Test connection", "Cancel", "Connect"), except: the Port field holds `3306` instead of `5432` (as long as the person has not typed a port; a typed port is kept when the type changes); there is no Schema field, and the Database field's hint reads "The database Paneloom reads. Its tables are the data source."; the SSL mode, the CA certificate, the reasons and their sentences, the Notice of a test and the focus rules are the same component with the same text. The request SHALL carry `type: "mysql"` and the fields, with no `schema` key. The dialog SHALL never show the server's text, the host or the URL, and the password field SHALL be cleared after a failed submit.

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

### Requirement: First-run logo

In addition to "Sources list and first run", when `GET /api/v1/sources` has answered `{ "sources": [] }` the first-run state SHALL show the animated logo of `animated-logo` once, after the `h1` and above the first-run sentence, for an admin and for anyone else. The logo SHALL be inserted when that state appears (so it plays then), and SHALL NOT be shown while the sources are loading, when the load has failed, or when the list has sources. The logo SHALL be the only picture of the first-run state: it takes the place of the `database` tile of the empty state, and the two are never shown together. The first-run text, the actions and the roles are as "The empty Sources page" says. The logo SHALL NOT take part in the focus order and SHALL NOT change what the heading, the status text or the actions announce.

#### Scenario: First run

- **GIVEN** `GET /api/v1/sources` answers `{ "sources": [] }`
- **WHEN** `go("#/sources")`
- **THEN** "Loading sources..." is shown first with no logo; then the heading "Sources", one element with the role `img` and the name "Paneloom", the first-run text and both actions

#### Scenario: Sources exist

- **GIVEN** the answer holds one source
- **THEN** there is no `#paneloom-p` on the screen

#### Scenario: The load fails

- **GIVEN** `GET /api/v1/sources` answers `500`
- **THEN** the alert "The sources could not be loaded." is shown and there is no logo; after "Try again" answers `{ "sources": [] }` the logo is inserted and plays

#### Scenario: Not an admin

- **GIVEN** the person is a viewer and the list is empty
- **THEN** the logo is shown above the heading "No sources yet" and the line "Ask an admin to connect a database or upload a CSV file.", and there is no `database` tile

#### Scenario: The list becomes empty

- **GIVEN** an admin deletes the last source
- **THEN** the first-run state appears and the logo is inserted and plays once

### Requirement: A source card

Each source SHALL be a card with `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding and `space-4` between its rows, at least 200 px high. Its top row SHALL show a 32 px type tile (`surface-sunken`, `radius-control`, a 16 px `icon-muted` icon of the source's type: `file-text` for a CSV, `database` for PostgreSQL) in place of a text badge, and at the right the ⋯ menu button, visible on hover and on focus within the card (always where there is no hover). The tile's icon and the type's label ("CSV", "PostgreSQL") SHALL come from one map from the source type, so that a new type is one entry. Under the row it SHALL show the name in `title` (one line, an ellipsis) and two lines in `label` and `text-subtle`: for a CSV "CSV · <rows> rows · <columns> columns · <currency>" (thousands separated by a comma; the currency segment only when one is set) and for a database "<type> · <currency>" with no table count; then "Uploaded <time>" for a CSV or "Connected <time>" for a database, followed by " · Used in <n> dashboards" ("Used in 1 dashboard"; "Not used yet" for none), the count being the source's `dashboardCount` from `GET /api/v1/sources` (the number of dashboards whose `sourceId` is the source's, however many there are); the page makes no request to `GET /api/v1/dashboards`. On hover the border SHALL be `border-strong`. The name SHALL be a link to `#/sources/<id>` with the accessible name "View data of <name>", stretched over the card so that a click anywhere that is not a control opens View data; there SHALL be no separate "View data" link. The ⋯ menu SHALL be present for an admin only, named "Actions for <name>", and hold, in order, "Currency", "Replace file" (a CSV only), a divider and "Delete source" (danger tone). <time> SHALL be written as "Relative time" of `app-navigation` says. A warning of the connection (`role_can_create`) SHALL stay in the card as a `warning` Notice under the meta lines. The card SHALL carry no Create dashboard button of its own except as "Create dashboard from a source" says.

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

- **WHEN** an admin opens "Actions for Shop orders" of a CSV source
- **THEN** it holds Currency, Replace file, a divider and Delete source; for a PostgreSQL source it holds Currency, a divider and Delete source; a non-admin has no ⋯

#### Scenario: A new type

- **WHEN** the type map gets one more entry
- **THEN** a source of that type shows its tile and label without another change to the card
