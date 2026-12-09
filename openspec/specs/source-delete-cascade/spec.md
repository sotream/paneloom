# source-delete-cascade Specification

## Purpose
TBD - created by archiving change source-delete-cascade. Update Purpose after archive.

## Requirements

### Requirement: Deleting a source deletes its dashboards

`DELETE /api/v1/sources/{id}?dashboards=<N>` SHALL, when the source has exactly N dashboards, delete those dashboards with their versions and the source in one transaction and answer `204`. When the number of dashboards differs from N it SHALL delete nothing and answer `409` `dashboards_changed` with the current list of `{ id, title }`. Without `dashboards`, a source that has dashboards SHALL still answer `409` `source_in_use`. A source with no dashboards SHALL be deleted whether or not `dashboards=0` is given. A CSV source's dataset SHALL be dropped after the transaction commits.

#### Scenario: The person saw the right list

- **WHEN** a source has 3 dashboards and the call has `dashboards=3`
- **THEN** the source and the 3 dashboards are gone and the answer is `204`

#### Scenario: A dashboard was added meanwhile

- **WHEN** the dialog showed 3 dashboards, one was added, and the call has `dashboards=3`
- **THEN** nothing is deleted and the answer is `409` `dashboards_changed` listing 4 dashboards

#### Scenario: No confirmation

- **WHEN** a source has dashboards and the call has no `dashboards`
- **THEN** the answer is `409` `source_in_use` and nothing is deleted

#### Scenario: Not an admin

- **WHEN** an `editor` calls the route
- **THEN** the answer is `403`

### Requirement: Audit of a deletion

A deletion SHALL write one audit row of kind `delete` for the source and one for each deleted dashboard, with the actor, the ids, the status, and text that names the source or the dashboard title. The rows SHALL hold no data rows and no sample values. `GET /api/v1/runs?kind=delete` SHALL return them.

#### Scenario: The log after a cascade

- **WHEN** a source with 2 dashboards is deleted by an admin
- **THEN** the audit log has 3 rows of kind `delete`, naming the admin

### Requirement: Deletion dialog

The dialog for deleting a source SHALL be a `danger` `Dialog` (see `dialog-notice`: an alert dialog, an "x" button named "Close" in the header, Cancel first and the danger button last at the right of the footer) titled "Delete “<source name>”?" with the name in curly quotes. Its text SHALL be these sentences in this order, each only where it applies, with the dashboards' titles in bold (`strong`, `body-strong`): when N is above 0, "N dashboards use this source and will be deleted too:" ("1 dashboard uses this source and will be deleted too:" for one) followed by the titles; when those dashboards have alerts or reports (`jobs-api`, "Job counts for the delete dialogs"), "Their 2 alerts and 1 report will be deleted too." ("Their 2 alerts will be deleted too.", "Their 1 report will be deleted too."; "1 alert", "2 alerts", "1 report", "2 reports"; a count of zero is left out), after the titles or the list and before the next sentence; for a PostgreSQL source "This removes the connection."; for a CSV source "The uploaded data is removed too."; and always last "This can’t be undone." When N is at most 5 and no title contains a comma, the titles SHALL be one bold run inside the sentence, separated by ", ", and followed by a full stop ("… will be deleted too: **A, B**."; the job sentence follows in the same paragraph). Otherwise the titles SHALL be the dialog list under the sentence (one bold row per title, the first six rows visible and the rest scrolling, the list reachable by keyboard), at most 100 titles then a row "and M more", and the remaining sentences follow the list. Its danger button SHALL read "Delete source and N dashboards" (N is the count; "Delete source" when N is 0; "Delete source and 1 dashboard" for one). Focus SHALL start on Cancel. Escape, the "Close" button, a click on the scrim and Cancel SHALL close it without a request. The app SHALL start reading the counts of the source (`jobs-api`) when its ⋯ menu opens and, after the click on Delete source, SHALL wait for them at most 500 ms; if they have not come, or failed, the job sentence is left out, and once the dialog is shown counts that arrive later SHALL NOT change its text (the list of dashboards loads as before). The text and the list are what the dialog's description reads.

#### Scenario: Three dashboards

- **WHEN** a source has 3 dashboards and an admin opens the dialog
- **THEN** it is named "Delete “CRM”?", the text says "3 dashboards use this source and will be deleted too: " with the 3 titles as one bold run separated by commas, then "This can’t be undone.", the footer holds "Cancel" then the danger button "Delete source and 3 dashboards", and Cancel has focus

#### Scenario: One dashboard

- **WHEN** a source has 1 dashboard
- **THEN** the sentence reads "1 dashboard uses this source and will be deleted too: A." with "A" in bold, and the button "Delete source and 1 dashboard"

#### Scenario: No dashboards

- **WHEN** a source has none
- **THEN** there is no sentence about dashboards and no list, the text is "This removes the connection. This can’t be undone." (a PostgreSQL source), and the button reads "Delete source"

#### Scenario: A CSV source

- **WHEN** a CSV source has 2 dashboards
- **THEN** the text ends "The uploaded data is removed too. This can’t be undone."

#### Scenario: Dashboards with alerts and a report

- **WHEN** a PostgreSQL source has 2 dashboards that hold 2 alerts and 1 report together
- **THEN** the text reads "2 dashboards use this source and will be deleted too: **A, B**. Their 2 alerts and 1 report will be deleted too. This removes the connection. This can’t be undone."

#### Scenario: Only a report

- **WHEN** the dashboards of a source hold 1 report and no alert
- **THEN** the job sentence is "Their 1 report will be deleted too."

#### Scenario: No jobs or counts not loaded

- **WHEN** the dashboards hold no alert and no report, or the count request failed
- **THEN** there is no job sentence, the text is as before this change, and the dialog and its button work as before

#### Scenario: Counts arrive late

- **WHEN** the person presses Delete source and the counts have not arrived 500 ms later
- **THEN** the dialog opens without the job sentence, and counts that arrive later do not change its text

#### Scenario: Changed list

- **WHEN** the server answers `dashboards_changed`
- **THEN** the dialog shows the new list and count and a `warning` `Notice` "The dashboards changed. Check the list and confirm again." above the footer, and nothing is deleted

#### Scenario: Six dashboards

- **WHEN** a source has 6 dashboards
- **THEN** the titles are the dialog list under the sentence, one bold row each, and "This can’t be undone." follows the list

#### Scenario: A comma in a title

- **WHEN** a source has 2 dashboards and one is titled "Sales, Q3"
- **THEN** the titles are the dialog list, so the comma cannot be read as a separator

#### Scenario: Many dashboards

- **WHEN** a source has 130 dashboards
- **THEN** the dialog lists 100 titles, then "and 30 more", and the button says 130

#### Scenario: Closing

- **WHEN** the dialog is open and the person presses Escape, "Close", Cancel or clicks the scrim
- **THEN** it closes, no request was made, and focus returns to the menu button

### Requirement: Danger styles

The design system SHALL have a danger `Button` (`status-error` fill, `status-error-hover` on hover, `text-on-accent` text, disabled like the primary button's disabled), used only as the confirm button of a destructive dialog. It SHALL have a `MenuItem` with `tone="danger"` (label and `trash-2` icon in `status-error`, the icon on the right, after the label) and a `MenuDivider` (1 px `border-default`, `space-1` above and below). In a menu, Delete SHALL be the last item, after a `MenuDivider`, with the `trash-2` icon in the danger tone at the right of the label. The confirm button of the dialog that deletes a dashboard, a source or a token SHALL be the danger Button.

#### Scenario: A danger menu item

- **WHEN** a ⋯ menu shows Delete
- **THEN** it is the last item, after a divider, with the label first and a `trash-2` icon after it at the right end, both in the danger tone, and keeps a text contrast of at least 4.5:1 in both themes

#### Scenario: Confirm button

- **WHEN** a destructive dialog is open
- **THEN** only its confirm button is the danger Button, it is the last button of the footer, and hover changes its fill to `status-error-hover`

### Requirement: Source row menu

The source row SHALL have a ⋯ menu, shown to admins only. Its items, in order, SHALL be "Replace file" (only for a CSV source; a PostgreSQL source has no such item), a `MenuDivider` (only when "Replace file" is there) and Delete, which stays the last item. "View data" is a link in the row only and SHALL NOT be an item of the menu (the row has one "View data", as `review-fixes-1` decided). "Replace file" SHALL have no icon, SHALL open the dialog of `source-screens` ("Replace the file of a CSV source") and SHALL NOT be danger-toned.

#### Scenario: Editor

- **WHEN** an editor views the sources
- **THEN** no row has the ⋯ menu

#### Scenario: A CSV source

- **WHEN** an admin opens the ⋯ menu of a CSV source
- **THEN** the items are "Replace file", a divider and "Delete source", in that order, and the row's "View data" is a link, not an item

#### Scenario: A PostgreSQL source

- **WHEN** an admin opens the ⋯ menu of a PostgreSQL source
- **THEN** the only item is "Delete source" (no divider)

### Requirement: Deleting a source deletes the jobs of its dashboards

Deleting a source with its dashboards (`DELETE /api/v1/sources/{id}?dashboards=N`) SHALL delete, in the same transaction, the alerts and reports of those dashboards with their runs and pending deliveries (through the foreign key `ON DELETE CASCADE`); a destination is not touched. The count `N` the person confirms is of dashboards only; the dialog says how many alerts and reports go too (see "Deletion dialog"), as information and not as a check.

#### Scenario: A source with jobs

- **GIVEN** a source with one dashboard that has an alert
- **WHEN** the source is deleted with `dashboards=1`
- **THEN** the source, the dashboard, the alert, its runs and its deliveries are gone, in one transaction
