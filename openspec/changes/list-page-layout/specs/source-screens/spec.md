## MODIFIED Requirements

### Requirement: Sources list and first run

`#/sources` SHALL follow `app-navigation` "List page layout" (no visible title, the visually hidden `h1` "Sources") and, while loading `GET /api/v1/sources`, an element `role="status"` with "Loading sources...". With sources it SHALL show a grid of source cards ("A source card"; the grid of "Page frame and grid") and, for an admin, the toolbar row with "Add source" at its right. With no source it SHALL show the empty state of "The empty Sources page" and no toolbar row. A failed load SHALL show `role="alert"` "The sources could not be loaded." with the button "Try again".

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

For an admin the Sources page SHALL show one action at the right of the toolbar row (`app-navigation` "List page layout"), a secondary `m` button "Add source" with the `plus` icon before the label and the `chevron-down` icon after it, while there is at least one source. It SHALL open a menu of three items in this order, each with a 16 px leading icon in `icon-muted`: "CSV file" (`file-text`), "PostgreSQL" (`database`) and "MySQL or MariaDB" (`database`). "CSV file" SHALL open the Upload CSV form (title "Upload CSV"); "PostgreSQL" and "MySQL or MariaDB" SHALL open the Connect form with that type already chosen ("The Connect dialog offers a database type"). The buttons of the first-run state are unchanged. Neither an editor nor a viewer SHALL see the action.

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
