## MODIFIED Requirements

### Requirement: The source of a draft

A draft SHALL start with a source chosen only when the choice is unambiguous: the source of the "Create dashboard" button it was opened from (`source-screens`, "Create dashboard from a source"), or the only source when the picker lists exactly one. Otherwise no source SHALL be chosen; the app SHALL NOT choose the last used source or any other default. The picker SHALL list the sources the panel's select lists today (those the caller may build on).

While no source is chosen the message box SHALL be disabled (see "Message box") and the source picker SHALL be the primary element of the composer, its trigger reading "Choose a source". The picker SHALL list the sources by name in natural order ("The source picker in Ask AI"), with no source put first. The app SHALL NOT remember a last used source in browser storage; the value stored under `paneloom.chat.source` by earlier versions is no longer read or written.

With no source at all, the picker SHALL offer "Add source" to an admin. It SHALL open a modal with the ways of the Sources page's "Add source": connecting a database (the Connect dialog) and uploading a CSV. A source added there SHALL be stored in Sources at once, by the same calls as on the Sources page, and SHALL stay there when the draft is left; it SHALL be chosen in the draft. An editor who is not an admin cannot add a source (`roles`, "The app follows the role"): with no source the picker SHALL offer no "Add source" and the panel SHALL show the line "Ask an admin to connect a database or upload a CSV file." With no source the panel SHALL NOT show a select with an empty list or with only the add actions.

With at least one source, an admin SHALL be able to add a source from the picker itself, through the actions of "The source picker in Ask AI"; a source added there follows the same rules as one added with "Add source" (stored in Sources at once, kept when the draft is left, chosen in the draft).

The chosen source SHALL always be visible as a chip in the chat, on a draft and on a stored dashboard. No message SHALL be sent without a chosen source, as `POST /api/v1/dashboards` requires `sourceId`. The look of the picker is "The source picker in Ask AI" (the designer, #759); the look of the chip stays the Designer's, in #523.

#### Scenario: Exactly one source

- **WHEN** an editor whose picker lists one source "Shop" opens `#/dashboards/new`
- **THEN** "Shop" is chosen, its chip shows, and the message box is enabled

#### Scenario: Opened from a source

- **WHEN** an editor with three sources presses "Create dashboard on CRM" on the Sources page
- **THEN** the draft has "CRM" chosen and its chip shows

#### Scenario: Several sources, none chosen

- **GIVEN** three sources "Shop", "CRM" and "Billing", and "Shop" was the source of the last dashboard stored in this browser
- **WHEN** an editor opens `#/dashboards/new` from the top bar
- **THEN** no source is chosen, the trigger reads "Choose a source", the message box is disabled, the picker lists "Billing", "CRM", "Shop" in that order, and no chip shows a source

#### Scenario: A remembered source that is gone

- **GIVEN** browser storage holds `paneloom.chat.source` with the id of a source that was deleted or that the caller lost access to
- **WHEN** an editor opens a draft with two sources
- **THEN** the picker lists the two sources by name, neither is chosen, the stored id is not offered and not read, and storing a dashboard writes no `paneloom.chat.source`

#### Scenario: No source, an admin

- **WHEN** an admin with no source opens `#/dashboards/new` and chooses "Add source" in the picker, then uploads a CSV "orders.csv"
- **THEN** the source is stored and listed on Sources, it is chosen in the draft with its chip, and the message box is enabled

#### Scenario: The added source outlives the draft

- **WHEN** an admin adds a source from a draft's picker and leaves the draft without sending
- **THEN** no dashboard is stored and the source is still listed on Sources

#### Scenario: No source, an editor

- **WHEN** an editor who is not an admin, with no source, opens `#/dashboards/new`
- **THEN** the picker offers no "Add source", the panel shows "Ask an admin to connect a database or upload a CSV file.", and the message box is disabled

## ADDED Requirements

### Requirement: The source picker in Ask AI

While there is at least one source, the source picker of the composer (on a draft, and on a stored dashboard that has no widget yet) SHALL be the searchable `SelectInput` "Data source" (`form-components`, "The searchable select") with `searchLabel` "Search sources", in place of the native select. Its menu SHALL open above the trigger when there is not room for it below (the picker sits at the bottom of the panel), as "The SelectMenu popup" places it.

The trigger SHALL be one line: the chosen source's name, cut in the middle when it does not fit (`form-components`, "A trigger cut in the middle, and a placeholder"), with the whole name as its `title`; with sources but none chosen it SHALL read "Choose a source".

Each source SHALL be one row with two lines of text and the check at the right:

- the name, in `body` and `text-default`, wrapping to at most two lines and breaking only after `_`, `-`, `.` or a space (any other place only when a part between two such characters does not fit on one line); a name that does not fit in two lines is cut in the middle with "…" so that its end stays, and the row's `title` holds the whole name;
- under it the meta, in `caption` and `text-subtle`: the engine and a count joined by " · ". The engine is "CSV", "PostgreSQL", or "MySQL" or "MariaDB" by the flavor of a `mysql` source (the words of the Sources list). The count of a CSV source is its `dataset.rowCount` in en-US grouping with "rows" ("CSV · 30,534 rows", "CSV · 1 row"). The count of a database source is its `tableCount` with "tables" ("PostgreSQL · 12 tables", "PostgreSQL · 1 table") when the source view carries it; without it the meta is the engine alone ("PostgreSQL"). A source with no count to show has the engine alone.

The rows SHALL be sorted by name in natural order, case-insensitively, numbers compared by value ("Sales v2" before "Sales v10"), ties by id; there SHALL be no sections and no suggested rows. The search SHALL match, case-insensitively, the name, the `type` (`csv`, `postgres`, `mysql`) and the engine of the meta ("CSV", "PostgreSQL", "MySQL", "MariaDB"); it SHALL NOT match the count. While there is a query the first match is the active row. When nothing matches the menu SHALL show `MenuMessage` `empty` "No sources match “<query>”." (the trimmed query).

For an admin, the menu SHALL end with an action block under a `MenuDivider` (`form-components`, "Actions under the list of a SelectMenu"), in this order: "Upload CSV…" with the `file-text` icon and "Connect Postgres…" with the `database` icon. The block SHALL be shown with no query, during a search and when nothing matches. Anyone who is not an admin SHALL see no action block and no divider for it. Choosing an action SHALL close the menu and open the same dialog as on the Sources page: "Upload CSV…" the dialog "Upload CSV", "Connect Postgres…" the dialog "Connect PostgreSQL" with PostgreSQL chosen. A source stored there SHALL be stored in Sources by the same calls as on the Sources page, added to the picker's list and chosen (on a draft as "The source of a draft" says; on an empty stored dashboard as if it were chosen from the list). Cancel, the close button or Escape in the dialog SHALL close it, leave the chosen value as it was (or none) and put focus on the trigger. The label "Connect database…" SHALL NOT be used for this action.

The "Add source" menu of the Sources page (CSV file, PostgreSQL, MySQL or MariaDB) and the picker with no source ("The source of a draft") SHALL NOT change. The texts of this requirement are the designer's (#759).

#### Scenario: The open menu

- **GIVEN** an admin's draft with the sources "Sales 2024 v10.csv" (CSV, 30,534 rows), "Sales 2024 v2.csv" (CSV, 1,204 rows) and "CRM" (PostgreSQL), none chosen
- **WHEN** the admin opens the picker
- **THEN** the trigger reads "Choose a source", focus is in the search field "Search sources", the rows are "CRM", "Sales 2024 v2.csv", "Sales 2024 v10.csv" in that order with the meta "PostgreSQL", "CSV · 1,204 rows" and "CSV · 30,534 rows" under the names, no row has the check, and under a divider the list ends with "Upload CSV…" and "Connect Postgres…", each with its icon

#### Scenario: The table count once the API has it

- **GIVEN** a PostgreSQL source "CRM" whose source view carries `tableCount` 12
- **WHEN** the picker is opened
- **THEN** its meta reads "PostgreSQL · 12 tables"

#### Scenario: Opens upward

- **WHEN** the picker at the bottom of the panel is opened in a window with less room below the trigger than the menu needs
- **THEN** the menu is placed 4 px above the trigger and lies inside the viewport

#### Scenario: A long name

- **GIVEN** a source "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv" in a 340 px panel
- **WHEN** the picker is opened, and later this source is chosen
- **THEN** its row shows two lines that break after `_`, `-` or `.`, the second line ends with "v12.csv", the cut is an "…" inside the name, the row's `title` is the whole name, the chosen trigger is one line that ends with "v12.csv" with an "…" inside, and the trigger's `title` is the whole name

#### Scenario: Search by type

- **WHEN** the person types "POSTGRES", then "csv"
- **THEN** "POSTGRES" lists "CRM" and "csv" lists the two CSV sources, the first match is active each time, and the action block is still under the list for the admin

#### Scenario: No match, an admin

- **WHEN** the admin types "invoices"
- **THEN** the menu shows "No sources match “invoices”." and under the divider "Upload CSV…" and "Connect Postgres…"; Enter does nothing, ArrowDown makes "Upload CSV…" active, and the value is unchanged

#### Scenario: An editor sees no actions

- **WHEN** an editor who is not an admin opens the picker, and then types "invoices"
- **THEN** the menu has no "Upload CSV…", no "Connect Postgres…" and no divider for them, and with the query it shows only "No sources match “invoices”."

#### Scenario: Adding from the menu

- **GIVEN** an admin's draft with "CRM" chosen
- **WHEN** the admin chooses "Upload CSV…" and uploads "orders_2024-11.csv"
- **THEN** the menu closed before the dialog "Upload CSV" opened, the source is listed on Sources, the picker's trigger shows the new source's name ("Orders 2024 11", named by the Upload dialog), its row has the check, its chip shows, and the message box is enabled

#### Scenario: Cancel keeps the value

- **GIVEN** an admin's draft with "CRM" chosen
- **WHEN** the admin chooses "Connect Postgres…" and the dialog "Connect PostgreSQL" opens, then presses Cancel
- **THEN** the dialog is closed, nothing is stored, the trigger still shows "CRM" and has focus

#### Scenario: Sources menu unchanged

- **WHEN** an admin with sources opens "Add source" on the Sources page
- **THEN** its items are still "CSV file", "PostgreSQL" and "MySQL or MariaDB"
