## MODIFIED Requirements

### Requirement: The empty Sources page

With no source, an admin's Sources page SHALL show the animated logo of "First-run logo" and the `EmptyState` of "Empty pages" without its tile. `EmptyState` takes an optional `icon`, and this page passes none, so the animated P is the only picture and the two are never shown together. The state SHALL have:

- the heading "Add your data";
- the line "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database.";
- two visible buttons side by side, not a menu: a primary "Connect database", which opens the Connect dialog with PostgreSQL chosen, and next to it a secondary "Upload CSV file", which opens the Upload CSV form. The dialog titles stay "Connect PostgreSQL" and "Upload CSV".

The page action "Add source" is not shown. The Type control inside the Connect dialog waits for `mysql-adapter` task 3.5.

A person who is not an admin (an editor or a viewer) SHALL see no animated logo. They SHALL see the `EmptyState` with its 48 px tile and a 24 px `icon-muted` `database` icon, the heading "No sources yet", the line "Ask an admin to connect a database or upload a CSV file." and no button.

#### Scenario: An admin

- **GIVEN** no source and an admin
- **THEN** the state shows the animated logo, "Add your data", the line "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database.", "Connect database" and "Upload CSV file" side by side, no tile and no "Add source" in the header

#### Scenario: The two actions

- **WHEN** an admin presses "Connect database", and later "Upload CSV file"
- **THEN** the dialog "Connect PostgreSQL" opens, and the dialog "Upload CSV" opens; no menu is shown

#### Scenario: Not an admin

- **GIVEN** no source and an editor
- **THEN** the state shows the `database` tile, "No sources yet", "Ask an admin to connect a database or upload a CSV file." and no button, and the page has no animated logo
