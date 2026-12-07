## MODIFIED Requirements

### Requirement: Replace the file of a CSV source

"Replace file" in the ⋯ menu of a CSV source (admin only, see `source-delete-cascade`, "Source row menu") SHALL start a flow of two dialogs, both the `Dialog` of the design system (`dialog-notice`) (Figma `PTD-Components`, page Dashboards & Sources: step 1 `861-10042`, step 2 with nothing broken `861-10312`, with broken widgets `861-10552`, the dark screens to the right of the light ones; designer issue #883): step 1 `type="upload"` (a `dialog`) and step 2 `type="confirm"` (an `alertdialog`, 480 px wide). Each has the "Close" button in its header and a `DialogFooter` (the main action last, on the right). This requirement says what the dialogs hold; their frame, spacing, motion, colours, close rules and initial focus are those of the Dialog component (Escape closes both; a click on the scrim closes the confirm, and closes the upload dialog while no file is chosen, its `dirty` being "a file is chosen"). The number of dashboards N and the widgets come from the `dashboards` of the preview; every number SHALL be written with thousands grouped by a comma ("4,112"), singular for 1 ("1 row", "1 column", "1 widget").

**Step 1, choose the file.** The title SHALL read `Replace the file of “<source name>”` (curly quotes). Above the field, one paragraph: when N is above 0, "Upload a newer version of this data. The dashboards, alerts and reports stay and read the new file. Keep the column names the same."; when N is 0, "Upload a newer version of this data." Under it one `FileDrop` in a `FormField` labelled "CSV file" with the hint of "Upload CSV" ("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns."), accepting `.csv`, `.tsv`, `text/csv` and `text/tab-separated-values`, with the same client checks and messages as the upload (one file, a `.csv` or `.tsv` name or a CSV or TSV type, not empty, at most 52428800 bytes). N is the number of dashboards of the source; step 1 SHALL read it from `dashboardCount` of the source (`GET /api/v1/sources`), so it needs no request of its own. The footer SHALL hold "Cancel" and "Replace file", the second `disabled` in this step (a chosen file is checked at once and leads to step 2, as before). Focus SHALL start on the file button. Choosing or dropping an accepted file SHALL call `POST /api/v1/sources/<id>/csv/preview` at once (`Content-Type: text/csv`, `x-paneloom-filename` the file name, the file as the body) and put the zone in its `uploading` state (its Cancel aborts the request and returns the zone to `selected`, status "Upload cancelled."). A failure of the file (`413`, `415`, `422`) SHALL be the error of the zone with the messages of the upload's table, and a failure of the server (`503`, `403`, `429`, no answer, another status) an `error` `Notice` in the dialog, with the file kept so the person can choose another or try again; no message holds a code. A `404` SHALL close the flow and remove the source from the list (it is gone).

**Step 2, confirm.** When the preview succeeds the first dialog SHALL close and the second SHALL open, titled `Replace the file of “<source name>”?`. Its body SHALL be, in this order, inside the dialog's description:

1. The new file: the `file-text` icon, the file name (`title` weight, one line, an ellipsis) and under it, in `label` and `text-subtle`, "<rows> rows (now <previousRows>) · <columns> columns (now <old columns>)". "(now …)" is written only for a number that changes; the new column count is `kept + retyped + added`, the old one `kept + retyped + removed`; with nothing changed the line is "<rows> rows · <columns> columns".
2. When `affected` is 0, one paragraph: "All N dashboards on this source will keep working." (3 or more), "Both dashboards on this source will keep working." (2), "The dashboard on this source will keep working." (1) or "No dashboard uses this source yet." (0). There is no list of dashboards.
3. When `affected` is above 0, a `warning` `Notice` titled "<n> widgets will stop working" ("1 widget will stop working") with the text "Columns they use are missing or have another type in the new file. You can edit the widgets afterwards.", and under it the affected widgets grouped by dashboard: the dashboard title in bold and, under it, one row per widget: a 16 px `icon-muted` icon of the widget's type (`type` of the preview; the same type-to-icon map as the scope chip of `chat-panel`), the widget's title, and the reason in `text-subtle`. The reason SHALL be `No “<column>” column` for a column that is `missing` and `“<column>” is <to> in the new file, it was <from>` for `type_changed` (<to> and <from> are `number`, `text`, `boolean`, `date` or `timestamp`, read from `columns.retyped` of the preview; written "a number" where the type is `number`, as in "was a number", and "text", "a yes/no value", "a date", "a timestamp" likewise), several columns of one widget joined by "; ". Dashboards without an affected widget are not listed. The list scrolls inside the dialog past 240 px (it takes keyboard focus when it scrolls, `aria-label` "Widgets that will stop working"); at most 100 widget rows show, then "and M more", the count exact.
4. Always last, one line: "The current data will be deleted. This can't be undone."

The footer SHALL hold, in this order: "Choose another file" (`ghost`, at the left; it goes back to step 1 with no request and no file chosen), "Cancel" (secondary) and the main button: "Replace file" (primary) when `affected` is 0, "Replace file anyway" (`danger`) when it is above 0. Focus SHALL start on "Cancel" in both cases. The main button SHALL call `PUT /api/v1/sources/<id>/csv?affected=<N>` where N is the `affected` of the preview, with `Content-Type: text/csv`, the header `x-paneloom-filename` and the same file as the body. While the request runs the main button SHALL be disabled and read "Replacing…" and "Cancel" and "Choose another file" SHALL be disabled; the Close button, Escape and the scrim SHALL do nothing (the screen's `onClose` ignores them while the request runs), and a visually hidden `role="status"` region SHALL say "Replacing the file." On `200` the dialog SHALL close, the list item SHALL show the new "<n> rows, <m> columns", focus SHALL return to the ⋯ button of the row and the page SHALL show the Notice of "The result of a replacement stays on the Sources page". On `409` `widgets_affected` the dialog SHALL show the `preview` of the answer in place of the old one (the Notice, the list and the main button follow it) with a `warning` `Notice` above the footer "The affected widgets changed. Check the list and confirm again." and nothing is replaced. On `409` `source_changed` the flow SHALL go back to step 1 with an `error` `Notice` "The file of this source was replaced while you were reading this. Choose the file again." On `413`, `415` and `422` it SHALL go back to step 1 with the error of the zone (the file may have changed on disk). On `404` it SHALL close and remove the source from the list. On any other failure an `error` `Notice` in the dialog SHALL say what happened in plain words ("Only an admin can replace a file." for `403`; the upload's texts for `429`, `503` and no answer), and the dialog stays so the person can try again or cancel. Cancel, Close, Escape and the scrim (when no request is running) SHALL end the flow with no further request and return focus to the ⋯ button.

#### Scenario: Open the flow

- **GIVEN** a CSV source "paneloom_shop_orders" with 2 dashboards and an admin
- **WHEN** the admin opens its ⋯ menu and chooses "Replace file"
- **THEN** a dialog named `Replace the file of “paneloom_shop_orders”` opens with the text "Upload a newer version of this data. The dashboards, alerts and reports stay and read the new file. Keep the column names the same.", the file zone labelled "CSV file" with the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.", the buttons "Cancel" and a disabled "Replace file" and a Close button, and focus is on the zone's "Choose file" button; for a source with no dashboard the text is only "Upload a newer version of this data."

#### Scenario: Analysing

- **WHEN** `orders.tsv` is chosen
- **THEN** `POST /api/v1/sources/<id>/csv/preview` is called with `content-type: text/csv`, `x-paneloom-filename: orders.tsv` and the file, the zone shows "Uploading orders.tsv" with its Cancel, "Replace file" stays disabled, and no `PUT` is made

#### Scenario: The confirm dialog with two dashboards

- **GIVEN** the source has the dashboards "Shop sales" and "Delivery time by city", the file `orders.csv` has 4,112 rows and 14 columns, the source had 3,808 rows and 15 columns, and the preview answers `affected` `0`
- **WHEN** the preview succeeds
- **THEN** an alert dialog named `Replace the file of “paneloom_shop_orders”?`, 480 px wide, is open with the `file-text` icon, "orders.csv" and "4,112 rows (now 3,808) · 14 columns (now 15)", the text "Both dashboards on this source will keep working.", no list of dashboards, no list of widgets, the line "The current data will be deleted. This can't be undone.", the buttons "Choose another file", "Cancel" and a primary "Replace file", a Close button, and focus is on "Cancel"

#### Scenario: One dashboard

- **GIVEN** the source has one dashboard, "Shop sales"
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "The dashboard on this source will keep working." and there is no list

#### Scenario: More than two dashboards

- **GIVEN** the source has five dashboards
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "All 5 dashboards on this source will keep working." and there is no list

#### Scenario: No dashboard

- **GIVEN** the source has no dashboard
- **WHEN** the preview succeeds
- **THEN** the paragraph reads "No dashboard uses this source yet.", and the button is still the primary "Replace file"

#### Scenario: Affected widgets are named before the confirm

- **GIVEN** the preview answers 3 affected widgets of "Shop sales": "Revenue by region" (a `BarChart`) with `delivery_days` missing, "Orders by status" (a `BarChart`) with `amount` retyped from `number` to `text`, and "Revenue" (a `KpiCard`) with `delivery_days` missing
- **WHEN** the confirm dialog opens
- **THEN** a `warning` `Notice` titled "3 widgets will stop working" says "Columns they use are missing or have another type in the new file. You can edit the widgets afterwards.", under it "Shop sales" in bold and three rows each with the icon of its type, the title, and "No “delivery_days” column", "“amount” is text in the new file, it was a number" and "No “delivery_days” column"; the main button is a `danger` button "Replace file anyway", focus is on "Cancel", the line "The current data will be deleted. This can't be undone." is last, and the Notice and the list are in the dialog's description; with one affected widget the title is "1 widget will stop working"

#### Scenario: A long list of widgets

- **GIVEN** the preview answers 130 affected widgets
- **THEN** the list scrolls inside the dialog past 240 px, shows 100 rows and then "and 30 more", and the Notice title says "130 widgets will stop working"

#### Scenario: Choose another file

- **WHEN** the person presses "Choose another file" at step 2
- **THEN** step 1 shows with no file chosen and no request was made

#### Scenario: Confirm

- **GIVEN** the preview answered `affected` `2`
- **WHEN** the person presses "Replace file anyway"
- **THEN** the call is `PUT /api/v1/sources/<id>/csv?affected=2` with `content-type: text/csv`, the file name header and the file, the button is disabled and reads "Replacing…", Cancel is disabled, Escape does nothing, and on `200` the dialog closes, the row shows the new counts, the Sources page shows the Notice of the result and focus is on the ⋯ button of the row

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
- **THEN** the first is a `dialog` and the second an `alertdialog`, each named by its title, the Close button is named "Close", the list takes keyboard focus when it scrolls, the status of the request is announced, Tab stays inside the dialog, the danger button is distinguished by its text and not by colour alone, and the page has no violation in either theme

#### Scenario: Layout

- **WHEN** the confirm dialog with 130 affected widgets is shown at 360 px and at 1280 px, in both themes
- **THEN** it has no horizontal scroll, the buttons stay visible without scrolling the page, the list scrolls inside the dialog, and on a phone the dialog is full width with 16 px margins

## ADDED Requirements

### Requirement: The result of a replacement stays on the Sources page

After a replacement succeeds (`200`) the Sources page SHALL show a `Notice` in the row of the "Add source" button: at the left of it, under it on a narrow window, at most 720 px wide. It replaces the `role="status"` paragraph the flow showed before. The Notice SHALL be `role="status"` and be one of:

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
