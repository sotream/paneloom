## MODIFIED Requirements

### Requirement: Message box

The box SHALL grow to 8 lines (160 px), then scroll. It SHALL have an arrow send button inside the field. The panel SHALL NOT show the source as a chip, a "Source: <name>" line or any other text under or above the box: the source is shown in the meta line under the dashboard's title (`app-navigation`, "Dashboard page header"). A message box SHALL only be shown with a source chosen: a draft always has one while the person has a source (see "The source of a draft"), and with no source the start screen shows the data step and no box (`dashboard-start-screen`, "The data step"). The send button SHALL be filled like a primary `Button` (`surface-inverse`, arrow in `icon-inverse`, `surface-inverse-hover` on hover) while it can send. While the message is empty or only whitespace, or a turn is running (the first request's store included), it SHALL carry `aria-disabled="true"` (not the `disabled` attribute, so it stays focusable), be filled `surface-inverse-disabled` with an arrow in `text-muted`, show `cursor: not-allowed`, and have no hover change, no press scale and no icon gesture; a click or Enter on it SHALL send nothing. Its tooltip SHALL NOT say "Send" while it is disabled: for an empty message it SHALL say "Type a request"; and while a turn is running it SHALL say "Waiting for the answer". When both hold, the empty message comes first. The reason text SHALL come from one function of the box's state, so a further reason can be added without changing the button. The design-system `MessageBox` SHALL have no `noSource` and no `source` prop (the no-source reason and its pending words of #523 go), and SHALL take an optional `leading` node drawn inside the field at its bottom left (the source trigger of the start screen) and an optional caption (absent on the start screen). The placeholder SHALL stay `text-subtle`.

A person who can read the conversation but not send to it (a viewer, or an editor whose access to the dashboard or its source does not allow sending) SHALL see no box: in its place the panel footer SHALL show the line "You can view this conversation but can’t send messages." (with a typographic apostrophe, U+2019, in "can’t").

#### Scenario: A long message

- **WHEN** the person types ten lines
- **THEN** the box is 160 px high and scrolls, and the send button stays inside the field

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard that has a conversation
- **THEN** the panel shows the log, no box named "Message to Ask AI" and the line "You can view this conversation but can’t send messages."

#### Scenario: An empty box

- **WHEN** a source is chosen and the message box is empty, or holds only spaces and line breaks
- **THEN** the send button has `aria-disabled="true"`, its fill is `surface-inverse-disabled`, its tooltip says "Type a request", and clicking it or pressing Enter in the box calls nothing

#### Scenario: No source chosen

- **GIVEN** an editor with no source, and a message carried in the tab's memory from an earlier draft
- **WHEN** the editor opens `#/dashboards/new`
- **THEN** no message box is shown (the start screen shows the data step), nothing can be sent, and the carried message is still in the tab's memory for the next draft that has a source

#### Scenario: A turn is running

- **WHEN** a turn is running and the box holds a message
- **THEN** the send button has `aria-disabled="true"`, looks disabled, its tooltip says "Waiting for the answer", and clicking it or pressing Enter sends nothing; the text stays editable

#### Scenario: Focus reaches the disabled button

- **WHEN** the person tabs to the send button of an empty box with a source chosen
- **THEN** it takes focus, shows the focus ring, and its tooltip "Type a request" is shown

#### Scenario: A message is typed

- **WHEN** a source is chosen and the person types a character that is not whitespace
- **THEN** the button has no `aria-disabled`, its fill is `surface-inverse`, it darkens to `surface-inverse-hover` on hover, and its tooltip says "Send"

#### Scenario: No hover or gesture while disabled

- **WHEN** the pointer is over the disabled send button
- **THEN** its fill does not change, it does not scale while pressed, and its icon does not move

#### Scenario: No source under the composer

- **WHEN** the panel of a dashboard on "Sales CRM" with widgets is open
- **THEN** the composer shows no "Sales CRM" chip and no "Source:" line, and the meta line under the title starts with "Sales CRM"

### Requirement: New dashboard

New dashboard SHALL open a draft (`app-navigation`, "A new dashboard is a draft until its first request") on the start screen (`dashboard-start-screen`), with its source chosen as "The source of a draft" says, the message field focused, and idea cards built from the chosen source's columns. Choosing a source with the trigger in the field SHALL only change the draft's source and SHALL send nothing. A stored dashboard that never had a turn opens on the same start screen; there the trigger SHALL be offered only while the dashboard has no widget and `GET /dashboards/:id` answers `sourceLocked: false` (the rule of `dashboards-api`, "A dashboard's source can change until it has had a widget"); a locked one shows the source as text in the trigger's place, so that it never offers a choice the server refuses. Changing it on a stored dashboard SHALL keep the dashboard (its address and history) and SHALL NOT delete and create another. In the panel layout (a dashboard with a widget or a conversation) the source SHALL NOT be offered for change and is shown only in the meta line under the title. A dashboard SHALL be stored only by its first request; opening or leaving a draft SHALL store nothing. A dashboard stored earlier with no widget SHALL stay listed and can be deleted.

#### Scenario: Choosing a source

- **WHEN** an editor with two sources opens `#/dashboards/new` from the top bar and chooses the other source with the trigger in the field
- **THEN** the draft's source is the chosen one, the idea cards follow it, the field keeps its text and nothing is stored

#### Scenario: Suggestions

- **WHEN** a draft is shown with a source chosen
- **THEN** the start screen offers idea cards built from that source's columns, the field is enabled and focused, and no request is sent

#### Scenario: Leaving empty

- **WHEN** the person leaves a draft without sending a message
- **THEN** no dashboard is stored and the Dashboards page does not list it

#### Scenario: An empty dashboard opened again

- **GIVEN** an empty dashboard with no conversation, stored earlier, with two sources available
- **WHEN** an editor opens it and chooses the other source with the trigger in the field
- **THEN** one `PUT` carries the empty document and `sourceId`, the address is the same, and the idea cards are those of the other source

#### Scenario: After the first widget

- **WHEN** the dashboard has a widget
- **THEN** the page has the panel layout, the source is in the meta line, and no source select is offered

#### Scenario: Emptied again

- **GIVEN** a dashboard that had a widget and was saved empty again (`sourceLocked: true`), with its conversation
- **WHEN** an editor opens it
- **THEN** the page shows the panel and the canvas of "Start from an idea", the source is in the meta line, and no source select is offered

#### Scenario: The server refuses

- **WHEN** the `PUT` answers `409` `source_locked`
- **THEN** the start screen says "This dashboard has had a widget, so its source can no longer change." and keeps the old source

### Requirement: Suggestions come from numeric columns

The ideas of an empty dashboard SHALL be built in code from the column names and types of the source (`suggestPrompts` of `@paneloom/model`), with no model call, no prompt and no value from the data. This is not prompt text: the model's prompt does not change. Columns that are an id, redacted, or text with more than 20 distinct values SHALL NOT be used (as today). A measure is a number column, a time a `date` or `timestamp` column, a category a text column with at most 20 distinct values (or an unknown count).

The ideas SHALL come from one table, the main table: the first table, in schema order, with a measure and a time or a category; else the first with a measure; else the first with a time or a category; else the first table. From it, at most one idea of each type, in this order, each returned with its `type`:

- `KpiCard`: "Total <measure>" with the first measure; with no measure, "Number of <rows>";
- `LineChart`, when there is a time: "<Measure> per month" with the first measure; with no measure, "Number of <rows> per month";
- `BarChart`, when there is a category: "<Measure> by <category>" with the second measure, or the first when there is one; with no measure, "Number of <rows> by <category>";
- `DataTable`: "Latest <rows>" when there is a time column (a `date` or `timestamp`); else, when there is a measure, "Top 10 <rows> by <measure>" with the first measure (a table, highest first); with no time and no measure, no `DataTable` idea. Without a date column "latest" would only mean insertion order.

Names SHALL be readable names (`humanField` of `@paneloom/catalog`), written inside the sentence with `inSentence` and with a capital first letter only at the start of the idea. "<rows>" SHALL be the last word of the readable name of the main table, in lower case, when it is a word of letters only, at least three letters long and not one of `data`, `dataset`, `table`, `sheet`, `export`, `file`, `csv`, `raw`, `temp`, `tmp`, `view`; otherwise it SHALL be "rows". No idea SHALL hold the table's full or raw name. Two ideas SHALL never have the same text (compared case-insensitively); a second one is dropped. At most four ideas are returned.

`GET /api/v1/sources/{id}/suggestions` SHALL answer `{ suggestions: [{ text, type }] }`, `type` one of `KpiCard`, `LineChart`, `BarChart`, `DataTable`; access and errors stay as they are.

#### Scenario: A table with measures

- **GIVEN** a table `metrics` with the columns `date`, `plan`, `mrr` and `churned_accounts`
- **THEN** the suggestions are, in order, "Total mrr" (`KpiCard`), "Mrr per month" (`LineChart`), "Churned accounts by plan" (`BarChart`) and "Latest metrics" (`DataTable`, there is a `date` column), and none counts rows

#### Scenario: A table with no measure

- **GIVEN** a table `tickets` with a `status` category and a `created_at` timestamp only
- **THEN** the suggestions are "Number of tickets" (`KpiCard`), "Number of tickets per month" (`LineChart`), "Number of tickets by status" (`BarChart`) and "Latest tickets" (`DataTable`; there is a time column)

#### Scenario: No date column, a measure

- **GIVEN** a table `orders` with a `status` category (5 values) and a number column `amount`, and no `date` or `timestamp` column
- **THEN** the suggestions are "Total amount" (`KpiCard`), "Amount by status" (`BarChart`) and "Top 10 orders by amount" (`DataTable`), and none holds "Latest"

#### Scenario: No date column, no measure

- **GIVEN** a table `tickets` with a `status` category only
- **THEN** the suggestions are "Number of tickets" (`KpiCard`) and "Number of tickets by status" (`BarChart`), and there is no `DataTable` idea

#### Scenario: A raw table name

- **GIVEN** the table `paneloom_shop_orders` with `id`, `ordered_at`, `status` (5 values), `quantity` and `total_amount`
- **THEN** the suggestions are "Total quantity", "Quantity per month", "Total amount by status" and "Latest orders", and none holds "paneloom" or "shop"

#### Scenario: No human name for the rows

- **GIVEN** a CSV whose only table is `data` with a number column `amount` and no time or category
- **THEN** the suggestions are "Total amount" (`KpiCard`) and "Top 10 rows by amount" (`DataTable`)

#### Scenario: One of each type

- **WHEN** suggestions are built for any schema
- **THEN** there are at most four, no two have the same `type` or the same text, and each has a `type`

### Requirement: The panel as drawn

The expanded panel SHALL have a header 48 px high with "Ask AI" in `title` at the left and the collapse button at the right (`space-4` before the title, `space-3` after the button), under a 1 px `border-default` line. The composer SHALL have `space-4` around it and `space-3` above, a 1 px `border-default` line above it, the message box 72 px high when empty (it grows to 8 lines as before), the placeholder in `text-subtle` and the typed text in `body` (13/20). The composer SHALL show no source (no chip and no "Source:" line, see "Message box") and, under the box, the visibility note "Visible to everyone with access to this dashboard." in `label` and `text-subtle`. The collapsed panel SHALL be a 48 px strip with one button (the `sparkles` icon, "Open Ask AI") at its top and, when an answer arrived while it was collapsed, an 8 px `accent-fill` dot at that button's top right corner. The measures 340 and 48 stay the designer's measures with no token.

#### Scenario: The composer

- **WHEN** the panel of a dashboard with a source "Sales CRM" is open
- **THEN** the composer shows no "Sales CRM" chip, and below the box a line reads "Visible to everyone with access to this dashboard."

#### Scenario: Unread

- **WHEN** an answer arrives while the panel is collapsed
- **THEN** an 8 px dot shows at the top right corner of the "Open Ask AI" button, and it goes when the panel is opened

### Requirement: The empty panel

The Ask AI panel SHALL NOT be shown on the start screen (`dashboard-start-screen`, "When the start screen shows"), so the panel has no empty state of its own: it SHALL show no illustration (no `paneloom-08`), no heading "Describe the dashboard you want", no "Say what you want to see…" line, no "This dashboard is saved with your first request." line, no "Data source" label, no source picker and no suggestions. The ideas are on the canvas: on the start screen under the field, and on "Start from an idea" for a dashboard with a conversation and no widget. The panel of a dashboard with no widget and a conversation SHALL show its conversation, as any panel.

#### Scenario: A new dashboard

- **WHEN** an editor opens `#/dashboards/new` and a source is chosen in the draft
- **THEN** there is no Ask AI panel, and the start screen shows the heading, the line, the field and the idea cards

#### Scenario: After the first message

- **WHEN** the person sends the first message from the start screen
- **THEN** the panel appears with that message and the running answer, with no heading, illustration, suggestions or source picker in it, and the composer shows the box and the visibility note

### Requirement: The source of a draft

A draft SHALL always start with a source chosen while the picker lists at least one: the source of the "Create dashboard" button it was opened from (`source-screens`, "Create dashboard from a source"); else the only source when the picker lists exactly one; else the source most recently used in this browser; else the source most recently added (the latest `createdAt` among the picker's sources, ties by id). The picker's own list stays in natural order by name. A source counts only while the picker lists it. The picker SHALL list the sources the panel's select lists today (those the caller may build on), by name in natural order ("The source picker in Ask AI"), with no source put first. There SHALL be no "Choose a source" state on a draft that has a source to choose.

The source most recently used SHALL be kept in `localStorage` under `paneloom.newDashboard.source` as the id of the source alone: written when the first request of a draft stores a dashboard (the draft's source), and read when a draft opens. It is not written by opening a draft, by the "Create dashboard" button or by choosing a source in a draft that is not sent. A stored id that the picker does not list (deleted, or no longer visible to the caller) SHALL be ignored, and a blocked or failing storage SHALL be treated as no stored id. The value stored under `paneloom.chat.source` by earlier versions SHALL still be neither read nor written. Nothing of this SHALL be sent to the server.

With no source at all, the start screen SHALL show the data step (`dashboard-start-screen`, "The data step"): an admin adds a source there through the dialogs of the Sources page, and the source added SHALL be stored in Sources at once, by the same calls as on the Sources page, SHALL stay there when the draft is left, and SHALL be chosen in the draft. An editor who is not an admin cannot add a source (`roles`, "The app follows the role"): the data step SHALL then offer no card and read "A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file." With no source the page SHALL NOT show a select with an empty list or with only the add actions.

With at least one source, an admin SHALL be able to add a source from the picker itself, through the actions of "The source picker in Ask AI"; a source added there follows the same rules (stored in Sources at once, kept when the draft is left, chosen in the draft).

The chosen source SHALL be named by the trigger in the start screen's field and, once the dashboard is stored, by the meta line under the title. No message SHALL be sent without a chosen source, as `POST /api/v1/dashboards` requires `sourceId`.

#### Scenario: Exactly one source

- **WHEN** an editor whose picker lists one source "Shop" opens `#/dashboards/new`
- **THEN** "Shop" is chosen, the trigger in the field names it, and the field is enabled

#### Scenario: Opened from a source

- **WHEN** an editor with three sources presses "Create dashboard on CRM" on the Sources page
- **THEN** the draft has "CRM" chosen and the trigger names it, whatever source is stored as most recently used

#### Scenario: Several sources, none chosen

- **GIVEN** three sources "Shop", "CRM" and "Billing", added in the order "Shop", "Billing", "CRM", and no source stored as most recently used in this browser (or storage blocked)
- **WHEN** an editor opens `#/dashboards/new` from the top bar
- **THEN** "CRM", the most recently added (not the first by name), is chosen, the field is enabled, there is no "Choose a source", and the picker lists "Billing", "CRM", "Shop" in that order

#### Scenario: The most recently used source

- **GIVEN** three sources, and the last dashboard stored from a draft in this browser was on "Shop"
- **WHEN** an editor opens `#/dashboards/new` from the top bar
- **THEN** "Shop" is chosen and the picker still lists the sources by name

#### Scenario: A remembered source that is gone

- **GIVEN** `paneloom.newDashboard.source` holds the id of a source that was deleted or that the caller lost access to, and `paneloom.chat.source` holds another id
- **WHEN** an editor opens a draft with two sources
- **THEN** the most recently added source is chosen, neither stored id is offered, and `paneloom.chat.source` is not read or written

#### Scenario: No source, an admin

- **WHEN** an admin with no source opens `#/dashboards/new` and chooses "Upload a CSV file", then uploads a CSV "orders.csv"
- **THEN** the source is stored and listed on Sources, it is chosen in the draft and named by the trigger, and the field is enabled

#### Scenario: The added source outlives the draft

- **WHEN** an admin adds a source from a draft and leaves the draft without sending
- **THEN** no dashboard is stored and the source is still listed on Sources

#### Scenario: No source, an editor

- **WHEN** an editor who is not an admin, with no source, opens `#/dashboards/new`
- **THEN** the start screen offers no card and no "Add source", reads "A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file.", and shows no field

### Requirement: The source picker in Ask AI

While there is at least one source, the source picker of the start screen (the trigger inside the field, `dashboard-start-screen`, "The source trigger in the field"; on a draft and on a stored dashboard that never had a turn) SHALL open the searchable `SelectMenu` (`form-components`, "The searchable select") with `searchLabel` "Search sources". Its menu SHALL open above the trigger when there is not room for it below, as "The SelectMenu popup" places it.

The trigger SHALL be the ghost trigger of `form-components` ("A ghost trigger for the searchable select"): one line with the source type's icon, the chosen source's name cut in the middle when it does not fit (`form-components`, "A trigger cut in the middle, and a placeholder"), with the whole name as its `title`, and `chevron-down`. It always names a source ("The source of a draft"); it has no "Choose a source" placeholder.

Each source SHALL be one row with two lines of text and the check at the right:

- the name, in `body` and `text-default`, wrapping to at most two lines and breaking only after `_`, `-`, `.` or a space (any other place only when a part between two such characters does not fit on one line); a name that does not fit in two lines is cut in the middle with "…" so that its end stays, and the row's `title` holds the whole name;
- under it the meta, in `caption` and `text-subtle`: the engine and a count joined by " · ". The engine is "CSV", "PostgreSQL", or "MySQL" or "MariaDB" by the flavor of a `mysql` source (the words of the Sources list). The count of a CSV source is its `dataset.rowCount` in en-US grouping with "rows" ("CSV · 30,534 rows", "CSV · 1 row"). The count of a database source is its `tableCount` with "tables" ("PostgreSQL · 12 tables", "PostgreSQL · 1 table") when the source view carries it; without it the meta is the engine alone ("PostgreSQL"). A source with no count to show has the engine alone.

The rows SHALL be sorted by name in natural order, case-insensitively, numbers compared by value ("Sales v2" before "Sales v10"), ties by id; there SHALL be no sections and no suggested rows. The search SHALL match, case-insensitively, the name, the `type` (`csv`, `postgres`, `mysql`) and the engine of the meta ("CSV", "PostgreSQL", "MySQL", "MariaDB"); it SHALL NOT match the count. While there is a query the first match is the active row. When nothing matches the menu SHALL show `MenuMessage` `empty` "No sources match “<query>”." (the trimmed query).

For an admin, the menu SHALL end with an action block under a `MenuDivider` (`form-components`, "Actions under the list of a SelectMenu"), in this order: "Upload CSV…" with the `file-text` icon and "Connect database…" with the `database` icon. The block SHALL be shown with no query, during a search and when nothing matches. Anyone who is not an admin SHALL see no action block and no divider for it. Choosing an action SHALL close the menu and open the same dialog as on the Sources page: "Upload CSV…" the dialog "Upload CSV", "Connect database…" the dialog "Connect PostgreSQL" with PostgreSQL chosen (its Type control offers MySQL or MariaDB as on the Sources page). A source stored there SHALL be stored in Sources by the same calls as on the Sources page, added to the picker's list and chosen (on a draft as "The source of a draft" says; on an empty stored dashboard as if it were chosen from the list). Cancel, the close button or Escape in the dialog SHALL close it, leave the chosen value as it was and put focus on the trigger. The label "Connect database…" replaces "Connect Postgres…" of #759, because the dialog covers MySQL or MariaDB too; the label "Connect Postgres…" SHALL NOT be used for this action.

The "Add source" menu of the Sources page (CSV file, PostgreSQL, MySQL or MariaDB) SHALL NOT change. The texts of this requirement are the designer's (#759).

#### Scenario: The open menu

- **GIVEN** an admin's draft with the sources "Sales 2024 v10.csv" (CSV, 30,534 rows), "Sales 2024 v2.csv" (CSV, 1,204 rows) and "CRM" (PostgreSQL), "CRM" chosen
- **WHEN** the admin opens the picker
- **THEN** focus is in the search field "Search sources", the rows are "CRM", "Sales 2024 v2.csv", "Sales 2024 v10.csv" in that order with the meta "PostgreSQL", "CSV · 1,204 rows" and "CSV · 30,534 rows" under the names, "CRM" has the check, and under a divider the list ends with "Upload CSV…" and "Connect database…", each with its icon

#### Scenario: The table count once the API has it

- **GIVEN** a PostgreSQL source "CRM" whose source view carries `tableCount` 12
- **WHEN** the picker is opened
- **THEN** its meta reads "PostgreSQL · 12 tables"

#### Scenario: Opens upward

- **WHEN** the picker in the field is opened in a window with less room below the trigger than the menu needs
- **THEN** the menu is placed 4 px above the trigger and lies inside the viewport

#### Scenario: A long name

- **GIVEN** a source "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv" on the start screen in a 320 px window
- **WHEN** the picker is opened, and later this source is chosen
- **THEN** its row shows two lines that break after `_`, `-` or `.`, the second line ends with "v12.csv", the cut is an "…" inside the name, the row's `title` is the whole name, the chosen trigger is one line that ends with "v12.csv" with an "…" inside, and the trigger's `title` is the whole name

#### Scenario: Search by type

- **WHEN** the person types "POSTGRES", then "csv"
- **THEN** "POSTGRES" lists "CRM" and "csv" lists the two CSV sources, the first match is active each time, and the action block is still under the list for the admin

#### Scenario: No match, an admin

- **WHEN** the admin types "invoices"
- **THEN** the menu shows "No sources match “invoices”." and under the divider "Upload CSV…" and "Connect database…"; Enter does nothing, ArrowDown makes "Upload CSV…" active, and the value is unchanged

#### Scenario: An editor sees no actions

- **WHEN** an editor who is not an admin opens the picker, and then types "invoices"
- **THEN** the menu has no "Upload CSV…", no "Connect database…" and no divider for them, and with the query it shows only "No sources match “invoices”."

#### Scenario: Adding from the menu

- **GIVEN** an admin's draft with "CRM" chosen
- **WHEN** the admin chooses "Upload CSV…" and uploads "orders_2024-11.csv"
- **THEN** the menu closed before the dialog "Upload CSV" opened, the source is listed on Sources, the trigger shows the new source's name ("Orders 2024 11", named by the Upload dialog) with the `file-text` icon, its row has the check, and the field keeps its text

#### Scenario: Cancel keeps the value

- **GIVEN** an admin's draft with "CRM" chosen
- **WHEN** the admin chooses "Connect database…" and the dialog "Connect PostgreSQL" opens, then presses Cancel
- **THEN** the dialog is closed, nothing is stored, the trigger still shows "CRM" and has focus

#### Scenario: Sources menu unchanged

- **WHEN** an admin with sources opens "Add source" on the Sources page
- **THEN** its items are still "CSV file", "PostgreSQL" and "MySQL or MariaDB"
