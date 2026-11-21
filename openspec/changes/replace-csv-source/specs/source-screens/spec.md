## MODIFIED Requirements

### Requirement: Upload a CSV

"Upload CSV" SHALL open a form (`role="dialog"`, name "Upload CSV") with the file drop zone `FileDrop` labelled "CSV file" (`accept=".csv,.tsv,text/csv,text/tab-separated-values"`, required, hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."), "Key" and "Name" (prefilled from the file name without extension, lowercased for the key where valid), the currency select, the buttons "Upload" and "Cancel", and the text "The file is stored in this server's sandbox database. Formulas are not run." "Upload" SHALL NOT be disabled by missing values, only while a request is in flight; on submit with no file the zone shows "Choose a CSV file to upload." and focus goes to it, with an invalid or empty Key or Name shown as in "Connect PostgreSQL". Submitting SHALL call `POST /api/v1/sources/csv?key=<key>&name=<name>` (values URL-encoded) with `Content-Type: text/csv` (also for a `.tsv` file: the server finds the separator itself), the header `x-paneloom-filename` (the file name) and the file as the body, put the zone in its uploading state (the file name, an indeterminate progress bar and a button "Cancel" that aborts the request), and on `201` close the form and add the source with the line "<n> rows, <m> columns" in its list item. A failure SHALL be shown with the message and the advice of the table in the design of `form-components` (what is wrong and how to fix it, never a code): a problem of the file is the error of the zone; `409` is the error of Key; a problem of the server is a `role="alert"` `Notice` at the top of the form.

#### Scenario: Upload

- **WHEN** the user picks `sales.csv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?key=sales&name=sales` with `content-type: text/csv` and `x-paneloom-filename: sales.csv`, the form closes, and the list shows "2 rows, 3 columns" for it

#### Scenario: No key field

- **WHEN** the user picks `Shop orders.csv`
- **THEN** Name is `Shop orders`, the hint under it ends with "Key: shop_orders", and there is no textbox named "Key"

#### Scenario: A tab separated file

- **WHEN** the user picks `sales.tsv` and presses "Upload"
- **THEN** the call is `POST /api/v1/sources/csv?key=sales&name=sales` with `content-type: text/csv` and `x-paneloom-filename: sales.tsv`, and the hint under the zone reads "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."

#### Scenario: A name from a file name

- **WHEN** the user picks `ariel_product_metrics.csv`
- **THEN** Name is "Ariel product metrics" and the hint under it ends with "Key: ariel_product_metrics"

#### Scenario: No file

- **WHEN** the user presses "Upload" with no file chosen
- **THEN** no call is made, the zone shows "Choose a CSV file to upload." and focus is on its "Choose file" button

#### Scenario: Cancel upload

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Cancel" in the zone
- **THEN** the request was aborted, the zone shows the file again, the form stays open with the values, and no error is shown

#### Scenario: Failures

- **GIVEN** `API` answers `413`, `415`, `422` (`reason` `csv_empty`), `503` in turn
- **THEN** the zone shows "That file is larger than 50 MB. ...", "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv.", "The file is empty. ..." and a `Notice` with "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings."

## ADDED Requirements

### Requirement: Replace the file of a CSV source

"Replace file" in the ⋯ menu of a CSV source (admin only, see `source-delete-cascade`, "Source row menu") SHALL start a flow of two dialogs, both the `Dialog` of the design system (`dialog-notice`) in the type the designer drew (Figma `PTD-Components`, Dialog `383:4235`): step 1 `type="upload"` (383:4180, a `dialog`, 480 px) and step 2 `type="confirm"` (383:4080, an `alertdialog`, 440 px). Each has the "Close" button in its header and a `DialogFooter` (Cancel first, the main action last, on the right). This requirement says what the dialogs hold; their frame, spacing, motion, colours, close rules and initial focus are those of the Dialog component (Escape closes both; a click on the scrim closes the confirm, and closes the upload dialog while no file is chosen, its `dirty` being "a file is chosen").

**Step 1, choose the file.** The title SHALL read `Replace the file of “<source name>”` (curly quotes) and the body SHALL be one `FileDrop` in a `FormField` labelled "CSV file" with the hint of "Upload CSV" ("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."), accepting `.csv`, `.tsv`, `text/csv` and `text/tab-separated-values`, with the same client checks and messages as the upload (one file, a `.csv` or `.tsv` name or a CSV or TSV type, not empty, at most 52428800 bytes). The only button is "Cancel". Focus SHALL start on the file button. Choosing or dropping an accepted file SHALL call `POST /api/v1/sources/<id>/csv/preview` at once (`Content-Type: text/csv`, `x-paneloom-filename` the file name, the file as the body) and put the zone in its `uploading` state (its Cancel aborts the request and returns the zone to `selected`, status "Upload cancelled."). A failure of the file (`413`, `415`, `422`) SHALL be the error of the zone with the messages of the upload's table, and a failure of the server (`503`, `403`, `429`, no answer, another status) an `error` `Notice` in the dialog, with the file kept so the person can choose another or try again; no message holds a code. A `404` SHALL close the flow and remove the source from the list (it is gone).

**Step 2, confirm.** When the preview succeeds the first dialog SHALL close and the second SHALL open, titled `Replace the file of “<source name>”?`, with the buttons "Cancel" (secondary) and "Replace file" (primary), no other button. Its body SHALL be, in this order, inside the dialog's description:

1. One paragraph: for N dashboards on the source, "No dashboard uses this source yet." (N is 0), "The dashboard on this source will read the new file." (1), "Both dashboards on this source will read the new file." (2) or "All N dashboards on this source will read the new file." (3 or more), and, when N is above 0, followed in the same paragraph by "Widgets keep working if the columns they use have the same names." (the designer's sentence, verbatim).
2. For N above 0, the titles of the dashboards as the dialog list, one bold row (`strong`) per title (as the deletion dialog's list: six rows show, then it scrolls and takes keyboard focus; at most 100 titles, then "and M more"; `aria-label` "Dashboards on this source"). The list comes from `dashboards` of the preview.
3. One line in the help style: "The new file has <rows> rows and <columns> columns" with, in brackets, the non-zero ones of "<a> new", "<r> not in the file", "<t> with another type" (no brackets when none), ending in a full stop.
4. When `affected` is above 0: "Widgets that use a column the new file lacks, or has with another type, will show an error until you edit them:" followed by a list grouped by dashboard: the dashboard title in bold and, under it, one row per affected widget: the widget title, a colon, and for each of its columns "<column> is missing" or "<column> is now <type>" (`number`, `text`, `boolean`, `date` or `timestamp`), separated by semicolons. At most 100 widget rows show, then "and M more"; the count is exact. This list SHALL be shown before the person can confirm (it is part of the dialog when it opens) and SHALL be read as part of the dialog's description.

Focus SHALL start on "Cancel". "Replace file" SHALL call `PUT /api/v1/sources/<id>/csv?affected=<N>` where N is the `affected` of the preview, with `Content-Type: text/csv`, the header `x-paneloom-filename` and the same file as the body. While the request runs, "Replace file" and "Cancel" SHALL be disabled, the Close button, Escape and the scrim SHALL do nothing (the screen's `onClose` ignores them while the request runs), and a visually hidden `role="status"` region SHALL say "Replacing the file." On `200` the dialog SHALL close, the list item SHALL show the new "<n> rows, <m> columns", focus SHALL return to the ⋯ button of the row and a `role="status"` line on the page (a paragraph, not a `Notice`) SHALL say "Replaced the file of <source name>. <n> rows, <m> columns." On `409` `widgets_affected` the dialog SHALL show the `preview` of the answer in place of the old one with a `warning` `Notice` above the footer "The affected widgets changed. Check the list and confirm again." and nothing is replaced. On `409` `source_changed` the flow SHALL go back to step 1 with an `error` `Notice` "The file of this source was replaced while you were reading this. Choose the file again." On `413`, `415` and `422` it SHALL go back to step 1 with the error of the zone (the file may have changed on disk). On `404` it SHALL close and remove the source from the list. On any other failure an `error` `Notice` in the dialog SHALL say what happened in plain words ("Only an admin can replace a file." for `403`; the upload's texts for `429`, `503` and no answer), and the dialog stays so the person can try again or cancel. Cancel, Close, Escape and the scrim (when no request is running) SHALL end the flow with no further request and return focus to the ⋯ button.

#### Scenario: Open the flow

- **GIVEN** a CSV source "paneloom_shop_orders" and an admin
- **WHEN** the admin opens its ⋯ menu and chooses "Replace file"
- **THEN** a dialog named `Replace the file of “paneloom_shop_orders”` opens with the file zone labelled "CSV file", the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.", one button "Cancel" and a Close button, and focus is on the zone's "Choose file" button

#### Scenario: Analysing

- **WHEN** `orders.tsv` is chosen
- **THEN** `POST /api/v1/sources/<id>/csv/preview` is called with `content-type: text/csv`, `x-paneloom-filename: orders.tsv` and the file, the zone shows "Uploading orders.tsv" with its Cancel, and no `PUT` is made

#### Scenario: The confirm dialog with two dashboards

- **GIVEN** the source has the dashboards "Shop sales" and "Delivery time by city" and the preview answers `affected` `0`
- **WHEN** the preview succeeds
- **THEN** an alert dialog named `Replace the file of “paneloom_shop_orders”?` is open with the text "Both dashboards on this source will read the new file. Widgets keep working if the columns they use have the same names.", a list of the two titles, the line "The new file has 1200 rows and 8 columns." (with the counts of the preview), no list of widgets, the buttons "Cancel" then "Replace file", a Close button, and focus is on "Cancel"

#### Scenario: One dashboard

- **GIVEN** the source has one dashboard, "Shop sales"
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "The dashboard on this source will read the new file. Widgets keep working if the columns they use have the same names." and the list shows the one title

#### Scenario: More than two dashboards

- **GIVEN** the source has five dashboards
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "All 5 dashboards on this source will read the new file. Widgets keep working if the columns they use have the same names." and the list shows the five titles

#### Scenario: No dashboard

- **GIVEN** the source has no dashboard
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "No dashboard uses this source yet." with neither the designer's second sentence nor a list, and the button is still "Replace file"

#### Scenario: Affected widgets are named before the confirm

- **GIVEN** the preview answers 2 affected widgets: "Revenue by region" of "Shop sales" with `amount` missing, and "Orders by status" of "Shop sales" with `status` retyped to `text`
- **WHEN** the confirm dialog opens
- **THEN** it says "Widgets that use a column the new file lacks, or has with another type, will show an error until you edit them:" and lists "Shop sales" with the rows "Revenue by region: amount is missing" and "Orders by status: status is now text", the button still reads "Replace file", and the list is in the dialog's description

#### Scenario: Confirm

- **GIVEN** the preview answered `affected` `2`
- **WHEN** the person presses "Replace file"
- **THEN** the call is `PUT /api/v1/sources/<id>/csv?affected=2` with `content-type: text/csv`, the file name header and the file, both buttons are disabled, Escape does nothing, and on `200` the dialog closes, the row shows the new counts, the page says "Replaced the file of paneloom_shop_orders. 1200 rows, 8 columns." and focus is on the ⋯ button of the row

#### Scenario: The affected widgets changed

- **GIVEN** the `PUT` answers `409` `widgets_affected` with a `preview` of 3 affected widgets
- **THEN** the dialog shows the 3 widgets and a `warning` `Notice` "The affected widgets changed. Check the list and confirm again.", and the data is not replaced

#### Scenario: A failure of the file at the second step

- **GIVEN** the `PUT` answers `422` `csv_invalid` with `reason` `csv_malformed` and `row` 5
- **THEN** the flow is back at step 1 with the zone showing the message for row 5, and no code is shown

#### Scenario: Cancel

- **WHEN** the person presses "Cancel", Close, or Escape in either dialog while no request runs
- **THEN** the flow ends, no `PUT` was made, and focus is on the ⋯ button of that row

#### Scenario: A file the checks refuse

- **WHEN** `report.pdf` is dropped in step 1
- **THEN** the zone shows "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV." and no request is made

#### Scenario: Not for everyone and not for PostgreSQL

- **WHEN** an editor views the sources, and an admin opens the menu of a PostgreSQL source
- **THEN** the editor sees no ⋯ menu and the PostgreSQL source's menu has no "Replace file"

#### Scenario: Accessibility

- **WHEN** both dialogs are read by role and checked by the `a11y` job
- **THEN** the first is a `dialog` and the second an `alertdialog`, each named by its title, the Close button is named "Close", the lists are named and take keyboard focus when they scroll, the status of the request is announced, Tab stays inside the dialog, and the page has no violation in either theme

#### Scenario: Layout

- **WHEN** the confirm dialog with 130 dashboards and 130 affected widgets is shown at 360 px and at 1280 px, in both themes
- **THEN** it has no horizontal scroll, the buttons stay visible without scrolling the page, the lists scroll inside the dialog, and on a phone the dialog is full width with 16 px margins
