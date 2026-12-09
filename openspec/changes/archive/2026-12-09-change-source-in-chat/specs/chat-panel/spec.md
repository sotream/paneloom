## MODIFIED Requirements

### Requirement: New dashboard

New dashboard SHALL open a draft (`app-navigation`, "A new dashboard is a draft until its first request") on the start screen (`dashboard-start-screen`), with its source chosen as "The source of a draft" says, the message field focused, and idea cards built from the chosen source's columns. Choosing a source with the trigger in the field SHALL only change the draft's source and SHALL send nothing. A stored dashboard that never had a turn opens on the same start screen; there the trigger SHALL be offered only while the dashboard has no widget and `GET /dashboards/:id` answers `sourceLocked: false` (the rule of `dashboards-api`, "A dashboard's source can change until it has had a widget"); a locked one shows the source as text in the trigger's place, so that it never offers a choice the server refuses. Changing it on a stored dashboard SHALL keep the dashboard (its address and history) and SHALL NOT delete and create another. In the panel layout (a dashboard with a widget or a conversation) the source SHALL be offered for change only by "A source change in the chat" (a dashboard that has never had a widget); otherwise it is shown only in the meta line under the title. A dashboard SHALL be stored only by its first request; opening or leaving a draft SHALL store nothing. A dashboard stored earlier with no widget SHALL stay listed and can be deleted.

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
- **THEN** the page has the panel layout, the source is in the meta line, and no source select and no "Change source" are offered

#### Scenario: Emptied again

- **GIVEN** a dashboard that had a widget and was saved empty again (`sourceLocked: true`), with its conversation
- **WHEN** an editor opens it
- **THEN** the page shows the panel and the canvas of "Start from an idea", the source is in the meta line, and neither a source select nor "Change source" is offered

#### Scenario: The server refuses

- **WHEN** the `PUT` answers `409` `source_locked`
- **THEN** the start screen says "This dashboard has had a widget, so its source can no longer change." and keeps the old source

### Requirement: The source picker in Ask AI

While there is at least one source, the source picker of the start screen (the trigger inside the field, `dashboard-start-screen`, "The source trigger in the field"; on a draft and on a stored dashboard that never had a turn) and the button "Change source" under the latest answer ("A source change in the chat") SHALL open the searchable `SelectMenu` (`form-components`, "The searchable select") with `searchLabel` "Search sources". Its menu SHALL open above the trigger when there is not room for it below, as "The SelectMenu popup" places it.

The trigger SHALL be the ghost trigger of `form-components` ("A ghost trigger for the searchable select"): one line with the source type's icon, the chosen source's name cut in the middle when it does not fit (`form-components`, "A trigger cut in the middle, and a placeholder"), with the whole name as its `title`, and `chevron-down`. It always names a source ("The source of a draft"); it has no "Choose a source" placeholder.

Each source SHALL be one row with two lines of text and the check at the right:

- the name, in `body` and `text-default`, wrapping to at most two lines and breaking only after `_`, `-`, `.` or a space (any other place only when a part between two such characters does not fit on one line); a name that does not fit in two lines is cut in the middle with "…" so that its end stays, and the row's `title` holds the whole name;
- under it the meta, in `caption` and `text-subtle`: the engine and a count joined by " · ". The engine is "CSV", "PostgreSQL", or "MySQL" or "MariaDB" by the flavor of a `mysql` source (the words of the Sources list). The count of a CSV source is its `dataset.rowCount` in en-US grouping with "rows" ("CSV · 30,534 rows", "CSV · 1 row"). The count of a database source is its `tableCount` with "tables" ("PostgreSQL · 12 tables", "PostgreSQL · 1 table") when the source view carries it; without it the meta is the engine alone ("PostgreSQL"). A source with no count to show has the engine alone.

The rows SHALL be sorted by name in natural order, case-insensitively, numbers compared by value ("Sales v2" before "Sales v10"), ties by id; there SHALL be no sections and no suggested rows. The search SHALL match, case-insensitively, the name, the `type` (`csv`, `postgres`, `mysql`) and the engine of the meta ("CSV", "PostgreSQL", "MySQL", "MariaDB"); it SHALL NOT match the count. While there is a query the first match is the active row. When nothing matches the menu SHALL show `MenuMessage` `empty` "No sources match “<query>”." (the trimmed query).

For an admin, the menu SHALL end with an action block under a `MenuDivider` (`form-components`, "Actions under the list of a SelectMenu"), in this order: "Upload CSV…" with the `file-text` icon and "Connect database…" with the `database` icon. The block SHALL be shown with no query, during a search and when nothing matches. Anyone who is not an admin SHALL see no action block and no divider for it. Choosing an action SHALL close the menu and open the same dialog as on the Sources page: "Upload CSV…" the dialog "Upload CSV", "Connect database…" the dialog "Connect PostgreSQL" with PostgreSQL chosen (its Type control offers MySQL or MariaDB as on the Sources page). A source stored there SHALL be stored in Sources by the same calls as on the Sources page, added to the picker's list and chosen (on a draft as "The source of a draft" says; on an empty stored dashboard, and from "Change source" in the chat, as if it were chosen from the list). Cancel, the close button or Escape in the dialog SHALL close it, leave the chosen value as it was and put focus on the trigger. The label "Connect database…" replaces "Connect Postgres…" of #759, because the dialog covers MySQL or MariaDB too; the label "Connect Postgres…" SHALL NOT be used for this action.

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

## ADDED Requirements

### Requirement: A source change in the chat

In the panel layout, under the latest answer of the conversation, after its options when it has them, the panel SHALL show one line: "Source: <name>" (`label`, `text-subtle`, the source's name cut in the middle when it does not fit, the whole name as its `title`) and, after it, the `Button` "Change source" (ghost, size `s`). The button SHALL open the source `SelectMenu` of "The source picker in Ask AI", with that menu's rows, order, search, admin actions and dialogs, placed as that requirement places it. The line and the button SHALL be shown only while all of these are true:

- the dashboard has never had a widget (`sourceLocked` is `false` in `GET /api/v1/dashboards/{id}`, "A dashboard's source can change until it has had a widget" of `dashboards-api`);
- the latest answer is a question (`clarify`) or a text (`message`); an answer with changes, a removal proposal and a failed or running turn show neither;
- the person can send messages ("View only" of this capability, and the layouts of `dashboard-start-screen`, "When the start screen shows");
- there is a source to choose besides the current one, or the person is an admin and can add one.

The line and the button SHALL be gone while a turn runs and come back when the latest answer settles.

Choosing another source SHALL keep the person in the chat, in the panel layout, and SHALL do all of these:

- call the server once (`POST /api/v1/dashboards/{id}/source`, "A source change keeps the conversation" of `dashboards-api`) with the dashboard's current version and the chosen source, and change nothing on the page until it answers; while it runs the button SHALL be disabled; on an error the old source stays and the options stay, and the error is shown under the line in `status-error` ("This dashboard has had a widget, so its source can no longer change." for `source_locked`);
- remove the options of the latest answer (they were written for the old source), leave its text, and leave every earlier message as it is;
- put the last request of the person (the last message of the person, the one the latest answer replied to) back into the message box, and NOT send it, unless that request is an unedited idea or a picked option, or the box already holds text; in those cases the box stays as it was. A request is an unedited idea or a picked option when the panel sent it from an idea card with no change, or from an option button; the panel knows this from the page's memory at the time of sending, so after a reload a request counts as typed. The text goes into the box with the caret at its end and focus moves to the box. A scope chip, if one is set, is not touched;
- show the new source in the line, in the meta line under the title and in the ideas on the canvas ("Start from an idea" of `dashboard-start-screen`, which are the suggestions of the dashboard's source), with no page reload.

The change SHALL leave no trace in the conversation: no message, no row, no line such as "Source changed", and no version in the dashboard's history. The panel SHALL NOT show a toast.

When the source the dashboard leaves is `restricted`, the server clears the chat ("A source change keeps the conversation") and the page SHALL do what it does for a dashboard with no conversation: the panel layout goes and the start screen is shown ("When the start screen shows"), the new source is chosen in its trigger, and the last request returns into the field under the rule above (the field stays empty for an unedited idea or a picked option). Focus SHALL move to the field.

#### Scenario: The line under a question

- **GIVEN** an editor on a dashboard that never had a widget, whose latest answer is the question "Which column do you mean?" with the options "city" and "channel", on the source "Shop", with another source available
- **THEN** under the options the panel shows "Source: Shop" in `label` and `text-subtle` and a ghost `s` button "Change source"

#### Scenario: Under a plain text

- **GIVEN** the latest answer is a text with no options ("There is no such data in this source.")
- **THEN** the line and "Change source" are under the text

#### Scenario: Not shown

- **WHEN** the latest answer has changes, or the dashboard has had a widget (even if it is empty again), or the person cannot send messages, or the person is not an admin and the picker lists only the current source, or a turn runs
- **THEN** neither "Source: <name>" nor "Change source" is shown

#### Scenario: An admin with one source

- **GIVEN** an admin and one source only
- **THEN** the line and the button are shown, and the menu holds the current source with the check and, under a divider, "Upload CSV…" and "Connect database…"

#### Scenario: Another source is chosen

- **GIVEN** a dashboard on the open source "Shop", the request "Revenue by region" answered with a text, and an empty message box
- **WHEN** the person chooses "CRM" in the menu opened by "Change source"
- **THEN** one request is sent to `POST /api/v1/dashboards/{id}/source`, the options of the answer are gone, the answer's text and the person's message stay, the line reads "Source: CRM", the meta line under the title names "CRM", the idea cards on the canvas are those of "CRM", the message box holds "Revenue by region" with focus and nothing is sent, and History shows no new version

#### Scenario: The field already has text

- **GIVEN** the person has typed "Orders by status" in the box
- **WHEN** the person changes the source
- **THEN** the box still holds "Orders by status" and the earlier request is not put back

#### Scenario: An unedited idea or a picked option

- **GIVEN** the last request was sent from an idea card with no change, or from an option button
- **WHEN** the person changes the source
- **THEN** the box stays empty, the options of the answer go, and nothing is sent

#### Scenario: After a reload

- **WHEN** the person reloads after changing the source
- **THEN** the panel shows the same messages with no source-change mark and "Source: CRM"; a request that was put back into the box is not there (it lived only in the page's memory). The options of the latest answer are shown again after a reload, because removing them is page memory too (decision pending with the designer)

#### Scenario: A restricted old source

- **GIVEN** the dashboard's source is restricted and the person has `use` on it and on "CRM"
- **WHEN** the person changes the source to "CRM"
- **THEN** the conversation is cleared, the page shows the start screen with "CRM" in the trigger, the last request is in the field, and the field has focus

#### Scenario: A source the person cannot use

- **GIVEN** a source the person has no `use` on
- **THEN** the menu does not list it, and a request for it to the server answers `404` `source_not_found`

#### Scenario: The server refuses

- **WHEN** the server answers `409` `source_locked` (a widget was added from another window)
- **THEN** the old source and the options stay and the panel shows "This dashboard has had a widget, so its source can no longer change."

#### Scenario: Keyboard

- **WHEN** the person tabs through the panel
- **THEN** "Change source" comes after the options of the answer and before the message box, opens its menu with Enter or Space, and after a choice focus is in the message box (or in the field of the start screen)

### Requirement: The model sees only the messages after a source change

The messages the chat route sends to the model as `history` SHALL be those stored after the dashboard's last source change only. The cut SHALL be applied where the route reads the last turns (the `historyTurns` limit is applied after it), and the count of questions answered by a question in a row SHALL be taken from the same messages. Messages before the cut SHALL stay stored and SHALL be returned by `GET /api/v1/dashboards/{id}/chat` as before. The first request after a change SHALL therefore reach the model with an empty history. The text of the prompt, its builder and its ids SHALL NOT change: only the list of messages passed into the existing `<history>` block is shorter. A dashboard that never changed its source has no cut.

#### Scenario: The first request after a change

- **GIVEN** a dashboard with two stored turns on "Shop" whose source was changed to "CRM"
- **WHEN** the person sends "Revenue by region"
- **THEN** the model's input holds an empty `<history>` and the request, and `GET .../chat` returns the two old turns and the new one

#### Scenario: Later requests

- **WHEN** a second request is sent after the change
- **THEN** its history holds the first request after the change and its answer, and nothing older

#### Scenario: Questions counted after the cut

- **GIVEN** two questions answered by questions in a row before the change
- **WHEN** a request is sent after the change
- **THEN** the limit on a second question in a row does not apply, as for a new conversation

#### Scenario: No change, no cut

- **WHEN** a dashboard whose source never changed gets a request
- **THEN** its history is the last turns as today

#### Scenario: The prompt text is the same

- **WHEN** the request after a change is built
- **THEN** the prompt text and its id are those of any other request with the same inputs
