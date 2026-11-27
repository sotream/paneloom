## MODIFIED Requirements

### Requirement: The empty Sources page

With no source, an admin's Sources page SHALL show the `EmptyState` of "Empty pages" (`app-navigation`) with the illustration `paneloom-04` (Figma `EmptyState page=sources`). The state SHALL have:

- the heading "Add your data";
- the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.";
- two visible buttons side by side, `space-6` (24 px) apart, not a menu: a primary "Connect Postgres", which opens the Connect dialog with PostgreSQL chosen, and a secondary "Upload CSV", which opens the Upload CSV form. The dialog titles stay "Connect PostgreSQL" and "Upload CSV".

The toolbar row and "Add source" are not shown. There is no animated logo, no mark and no tile in the state.

A person who is not an admin (an editor or a viewer) SHALL see the `EmptyState` with the illustration `paneloom-02`, the heading "No sources yet", the line "Ask an admin to connect a database or upload a CSV file." and no button.

#### Scenario: An admin

- **GIVEN** no source and an admin
- **THEN** the state shows `paneloom-04`, "Add your data", the line, and "Connect Postgres" and "Upload CSV" side by side 24 px apart, with no tile, no animated logo and no "Add source"

#### Scenario: The two actions

- **WHEN** an admin presses "Connect Postgres", and later "Upload CSV"
- **THEN** the dialog "Connect PostgreSQL" opens, and the dialog "Upload CSV" opens; no menu is shown

#### Scenario: Not an admin

- **GIVEN** no source and an editor
- **THEN** the state shows `paneloom-02`, "No sources yet", "Ask an admin to connect a database or upload a CSV file." and no button, and the page has no animated logo and no tile

#### Scenario: The mark takes the icon's place

- **GIVEN** no source and an admin
- **THEN** there is no mark any more: `document.querySelectorAll("#paneloom-p").length` is 0, there is no 48 px tile, and the bottom of the illustration is 24 px above the heading

## REMOVED Requirements

### Requirement: First-run logo

**Reason**: The designer replaced the animated P in the empty Sources state with the illustration `paneloom-04` (#745 and her comment there: the `mark` prop of #739 goes away). The owner decided on 27 Nov to remove the animated P from the app and keep it only in the README.

**Migration**: The first-run state is "The empty Sources page" with its illustration. The README keeps the animated P (`animated-logo` "The README picture").
