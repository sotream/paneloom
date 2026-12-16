## MODIFIED Requirements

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

