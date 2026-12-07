## MODIFIED Requirements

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

### Requirement: Deleting a source deletes the jobs of its dashboards

Deleting a source with its dashboards (`DELETE /api/v1/sources/{id}?dashboards=N`) SHALL delete, in the same transaction, the alerts and reports of those dashboards with their runs and pending deliveries (through the foreign key `ON DELETE CASCADE`); a destination is not touched. The count `N` the person confirms is of dashboards only; the dialog says how many alerts and reports go too (see "Deletion dialog"), as information and not as a check.

#### Scenario: A source with jobs

- **GIVEN** a source with one dashboard that has an alert
- **WHEN** the source is deleted with `dashboards=1`
- **THEN** the source, the dashboard, the alert, its runs and its deliveries are gone, in one transaction
