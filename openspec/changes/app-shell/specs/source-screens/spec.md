## MODIFIED Requirements

### Requirement: Sources list and first run

`#/sources` SHALL show the page header "Sources" (see "Page header" of `app-navigation`) and, while loading `GET /api/v1/sources`, an element `role="status"` with "Loading sources...". With sources it SHALL show a grid of source cards ("A source card"; the grid of "Page frame and grid") and, for an admin, the page action "Add source" at the right of the header. With no source it SHALL show the empty state of "The empty Sources page" and no page action. A failed load SHALL show `role="alert"` "The sources could not be loaded." with the button "Try again".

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

## ADDED Requirements

### Requirement: A source card

Each source SHALL be a card with `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding and `space-4` between its rows, at least 200 px high. Its top row SHALL show a 32 px type tile (`surface-sunken`, `radius-control`, a 16 px `icon-muted` icon of the source's type: `file-text` for a CSV, `database` for PostgreSQL) in place of a text badge, and at the right the ⋯ menu button, visible on hover and on focus within the card (always where there is no hover). The tile's icon and the type's label ("CSV", "PostgreSQL") SHALL come from one map from the source type, so that a new type is one entry. Under the row it SHALL show the name in `title` (one line, an ellipsis) and two lines in `label` and `text-subtle`: for a CSV "CSV · <rows> rows · <columns> columns · <currency>" (thousands separated by a comma; the currency segment only when one is set) and for a database "<type> · <currency>" with no table count; then "Uploaded <time>" for a CSV or "Connected <time>" for a database, followed by " · Used in <n> dashboards" ("Used in 1 dashboard"; "Not used yet" for none), the count being the number of dashboards whose `sourceId` is the source's. On hover the border SHALL be `border-strong`. The name SHALL be a link to `#/sources/<id>` with the accessible name "View data of <name>", stretched over the card so that a click anywhere that is not a control opens View data; there SHALL be no separate "View data" link. The ⋯ menu SHALL be present for an admin only, named "Actions for <name>", and hold, in order, "Currency", "Replace file" (a CSV only), a divider and "Delete source" (danger tone). A warning of the connection (`role_can_create`) SHALL stay in the card as a `warning` Notice under the meta lines. The card SHALL carry no Create dashboard button of its own except as "Create dashboard from a source" says.

#### Scenario: A CSV card

- **GIVEN** a CSV source "Shop orders" with 3808 rows, 15 columns, currency UAH, uploaded today, used by 2 dashboards
- **THEN** the card shows the file tile, "Shop orders", "CSV · 3,808 rows · 15 columns · UAH" and "Uploaded now · Used in 2 dashboards"

#### Scenario: A database card

- **GIVEN** a PostgreSQL source "Sales CRM", currency USD, connected 3 days ago, used by 1 dashboard
- **THEN** the card shows the database tile, "PostgreSQL · USD" and "Connected 3 d ago · Used in 1 dashboard", and no table count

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

### Requirement: Create dashboard from a source

A source card SHALL have a secondary `s` (28 px) button with the `plus` icon labelled "Create dashboard", with the accessible name "Create dashboard on <name>", for the roles `editor` and `admin` (a viewer has none), at the bottom of the card. Pressing it SHALL store the source as the one the next new dashboard starts on (the stored choice of the Ask AI panel) and go to `#/dashboards/new`; the page SHALL have no primary button of its own. A source just added SHALL show the button in its card at once and the app SHALL NOT navigate after adding: the person stays on Sources. While a dashboard is being created the button SHALL be disabled with a spinner, as `app-navigation` says of every New dashboard button. This requirement replaces the one of the same behaviour in `review-fixes-2`.

#### Scenario: A source card

- **GIVEN** an editor and a source "CRM"
- **WHEN** the editor presses "Create dashboard on CRM"
- **THEN** the app goes to `#/dashboards/new` and the empty dashboard is created on "CRM"

#### Scenario: Right after adding

- **WHEN** a source is connected or a CSV is uploaded
- **THEN** the dialog closes, the person is still on Sources, and the new card, washed with `accent-wash` once, shows "Create dashboard"

#### Scenario: A viewer

- **WHEN** a viewer opens Sources
- **THEN** no card has "Create dashboard"

### Requirement: Add source

For an admin the Sources page SHALL show one page action, a secondary `m` button "Add source" with the `plus` icon, while there is at least one source. It SHALL open a menu with "Upload CSV" and "Connect PostgreSQL", which open the same forms as the buttons of the first-run state. Neither an editor nor a viewer SHALL see the action.

#### Scenario: Add a CSV

- **WHEN** an admin presses "Add source" and chooses "Upload CSV"
- **THEN** the Upload CSV form opens

#### Scenario: Not an admin

- **WHEN** an editor opens Sources
- **THEN** there is no "Add source"

### Requirement: The empty Sources page

With no source the Sources page SHALL show the animated logo of "First-run logo" and the `EmptyState` of "Empty pages": the `database` tile, the heading "Add your data", the line "Upload a CSV or connect PostgreSQL. Paneloom only reads it: nothing is changed in your database." and, for an admin, a primary "Upload CSV" button and a secondary "Connect PostgreSQL" button; the page action "Add source" is not shown. A person who is not an admin SHALL see the heading "No data source yet" and the line "Ask an admin to connect one." and no button.

#### Scenario: An admin

- **GIVEN** no source and an admin
- **THEN** the state shows "Add your data", the line, "Upload CSV" and "Connect PostgreSQL", and no "Add source" in the header

#### Scenario: Not an admin

- **GIVEN** no source and an editor
- **THEN** the state shows "No data source yet", "Ask an admin to connect one." and no button
