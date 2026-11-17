## MODIFIED Requirements

### Requirement: Deletion dialog

The dialog for deleting a source SHALL be a `danger` `Dialog` (see `dialog-notice`: an alert dialog, an "x" button named "Close" in the header, Cancel first and the danger button last at the right of the footer) titled "Delete “<source name>”?" with the name in curly quotes. Its text SHALL be these sentences in this order, each only where it applies, with the dashboards' titles in bold (`strong`, `body-strong`): when N is above 0, "N dashboards use this source and will be deleted too:" ("1 dashboard uses this source and will be deleted too:" for one) followed by the titles; for a PostgreSQL source "This removes the connection."; for a CSV source "The uploaded data is removed too."; and always last "This can’t be undone." When N is at most 5 and no title contains a comma, the titles SHALL be one bold run inside the sentence, separated by ", ", and followed by a full stop ("… will be deleted too: **A, B**."). Otherwise the titles SHALL be the dialog list under the sentence (one bold row per title, the first six rows visible and the rest scrolling, the list reachable by keyboard), at most 100 titles then a row "and M more", and the remaining sentences follow the list. Its danger button SHALL read "Delete source and N dashboards" (N is the count; "Delete source" when N is 0; "Delete source and 1 dashboard" for one). Focus SHALL start on Cancel. Escape, the "Close" button, a click on the scrim and Cancel SHALL close it without a request. The text and the list are what the dialog's description reads.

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
