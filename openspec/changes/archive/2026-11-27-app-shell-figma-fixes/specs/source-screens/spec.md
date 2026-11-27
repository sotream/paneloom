## MODIFIED Requirements

### Requirement: First-run logo

In addition to "Sources list and first run", when `GET /api/v1/sources` has answered `{ "sources": [] }` the first-run state SHALL show the animated logo of `animated-logo` once, inside the `EmptyState` of the state, in its icon slot (`mark`), below the `h1` and above the heading, for an admin. Anyone else sees the `database` tile of "The empty Sources page" and no logo. The logo SHALL be inserted when that state appears (so it plays then), and SHALL NOT be shown while the sources are loading, when the load has failed, or when the list has sources. The logo SHALL be the only picture of the first-run state: it takes the place of the `database` tile inside the `EmptyState`, with no tile, and the two are never shown together; it is not a sibling above the `EmptyState`. The first-run text, the actions and the roles are as "The empty Sources page" says. The logo SHALL NOT take part in the focus order and SHALL NOT change what the heading, the status text or the actions announce.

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
- **THEN** the `database` tile is shown above the heading "No sources yet" and the line "Ask an admin to connect a database or upload a CSV file.", and there is no logo

#### Scenario: The list becomes empty

- **GIVEN** an admin deletes the last source
- **THEN** the first-run state appears and the logo is inserted and plays once

### Requirement: The empty Sources page

With no source, an admin's Sources page SHALL show the `EmptyState` of "Empty pages" with the animated logo of "First-run logo" in its icon slot, through the optional `mark` prop (no 48 px tile; the gap from the mark to the heading is the icon gap, 16 px; Figma `EmptyState page=sources`). This page passes no `icon`, so the animated P is the only picture and the two are never shown together. The logo is one inline copy, mounted once and never hidden or remounted by the `EmptyState`. The state SHALL have:

- the heading "Add your data";
- the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.";
- two visible buttons side by side, not a menu: a primary "Connect database", which opens the Connect dialog with PostgreSQL chosen, and next to it a secondary "Upload CSV file", which opens the Upload CSV form. The dialog titles stay "Connect PostgreSQL" and "Upload CSV".

The page action "Add source" is not shown. The Type control inside the Connect dialog waits for `mysql-adapter` task 3.5.

A person who is not an admin (an editor or a viewer) SHALL see no animated logo. They SHALL see the `EmptyState` with its 48 px tile and a 24 px `icon-muted` `database` icon, the heading "No sources yet", the line "Ask an admin to connect a database or upload a CSV file." and no button.

#### Scenario: An admin

- **GIVEN** no source and an admin
- **THEN** the state shows the animated logo inside the `EmptyState` in the icon's place, "Add your data", the line, "Connect database" and "Upload CSV file" side by side, no tile and no "Add source" in the header

#### Scenario: The two actions

- **WHEN** an admin presses "Connect database", and later "Upload CSV file"
- **THEN** the dialog "Connect PostgreSQL" opens, and the dialog "Upload CSV" opens; no menu is shown

#### Scenario: Not an admin

- **GIVEN** no source and an editor
- **THEN** the state shows the `database` tile, "No sources yet", "Ask an admin to connect a database or upload a CSV file." and no button, and the page has no animated logo

#### Scenario: The mark takes the icon's place

- **GIVEN** no source and an admin
- **THEN** `#paneloom-p` is inside the `EmptyState`, there is no 48 px tile, the mark's bottom is 16 px above the heading, and `document.querySelectorAll("#paneloom-p").length` is 1
