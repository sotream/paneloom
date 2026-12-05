# chat-panel Specification

## Purpose
TBD - created by archiving change chat-panel. Update Purpose after archive.

## Requirements

### Requirement: Assistant panel

A dashboard page SHALL have an "Ask AI" panel on the left, 340 px wide, with a header ("Ask AI" and a collapse button), a message box and the conversation of that dashboard. It SHALL replace the Build form and the inspector's Refine field. The conversation SHALL be kept with the dashboard, be one thread per dashboard and be the same for everyone who can open it.

#### Scenario: A reload

- **WHEN** a person sends two messages and reloads the page
- **THEN** the panel shows both messages and the answers

### Requirement: The conversation

The person's messages SHALL sit on the right on `surface-sunken`. An AI answer SHALL show its steps (a pulsing dot, then a check), a summary of the changes and Undo.

While the pointer is on a summary row, or keyboard focus is in it, that row's widget SHALL be in `peek` on the canvas (2 px `border-strong`, see "Peek" of `widget-shell`), and it leaves `peek` when the pointer or focus leaves the row. Hovering a row SHALL NOT show or hold the `accent-wash`. The wash is only for a widget changed through the chat ("Highlight of a changed widget" of `widget-animations`). The row keeps its own `accent-wash` background on hover and focus, and its focus ring.

Type and measures:

- the text of a message (the person's and the AI's) SHALL be in `body` (13/20);
- the steps of an answer SHALL be in `label` (12/16);
- the log SHALL have 16 px of padding on every side (`space-4`);
- a summary row SHALL have 6 px of padding above and below and 10 px at the sides (the designer's measures, with no token);
- the row's action word ("Added", "Changed") SHALL be in `label` and `text-muted` (WAITING: Figma draws "Changed" in `text-subtle`; it stays `text-muted` until the designer answers).

A new message SHALL appear with a fade plus a 4 px rise (`base`, `enter`); under reduced motion only the fade stays, at `fast`.

#### Scenario: Hovering a summary row

- **WHEN** the person hovers the row "Sales by category" in an answer's summary
- **THEN** that widget shows a 2 px `border-strong` border and no wash, and the border goes back when the pointer leaves

#### Scenario: Focusing a summary row

- **WHEN** the person moves keyboard focus to the row "Sales by category"
- **THEN** that widget is in `peek` until focus leaves the row, and focus stays on the row

#### Scenario: A change still washes

- **WHEN** a chat turn changes "Sales by category"
- **THEN** that widget shows the wash once its new data is shown, holds it 1200 ms and loses it over `--motion-duration-slow`, whether or not a row is hovered

#### Scenario: Text sizes

- **WHEN** the panel shows a message, an answer with its steps and a summary "Added 7 widgets"
- **THEN** the message text is 13 px with a 20 px line, a step is 12 px with a 16 px line, the log has 16 px of padding on all four sides, a summary row has `padding: 6px 10px`, and "Added" is `text-muted`

#### Scenario: A clarifying question

- **WHEN** the model asks "There is no "region" column. Which one did you mean?" with the options city and channel
- **THEN** the panel shows two buttons, and choosing one posts it to the history as a normal message

### Requirement: Message box

The box SHALL grow to 8 lines (160 px), then scroll. It SHALL have an arrow send button inside the field, and the panel SHALL show the chosen source as a chip (see "The source of a draft"). While no source is chosen (on a draft) the box SHALL be disabled: it takes no typing, and a message carried into the draft stays shown in it. The send button SHALL be filled like a primary `Button` (`surface-inverse`, arrow in `icon-inverse`, `surface-inverse-hover` on hover) while it can send. While no source is chosen, the message is empty or only whitespace, or a turn is running (the first request's store included), it SHALL carry `aria-disabled="true"` (not the `disabled` attribute, so it stays focusable), be filled `surface-inverse-disabled` with an arrow in `text-muted`, show `cursor: not-allowed`, and have no hover change, no press scale and no icon gesture; a click or Enter on it SHALL send nothing. Its tooltip SHALL NOT say "Send" while it is disabled: with no source chosen it SHALL say that a source must be chosen first (the words are the Designer's, in #523); for an empty message it SHALL say "Type a request"; and while a turn is running it SHALL say "Waiting for the answer". When several hold, no source comes first, then the empty message. The reason text SHALL come from one function of the box's state, so a further reason can be added without changing the button. The placeholder SHALL stay `text-subtle`.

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

- **GIVEN** a draft with no source chosen and a message carried into it from an earlier draft
- **WHEN** the person tries to type in the box, clicks the send button or presses Enter
- **THEN** the box takes no typing and shows the carried message, the send button has `aria-disabled="true"` and a tooltip that is not "Send" or "Type a request", and nothing is sent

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

### Requirement: One conversation builds and edits

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today. A removal SHALL happen only when the person applies the proposal. When a removal is applied, the version it stores SHALL have every empty row closed, the ones the removal empties and the ones that were already empty before: a row index that no remaining widget covers (`row` to `row + h - 1`) SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`, keeping its `col`, `w`, `h` and the order of the widgets. A `Filter` that goes with the removal because all its targets were removed counts as removed; a `Filter` that stays with fewer targets moves nothing. A space beside a remaining widget SHALL stay as it is. The closed `layout` SHALL be stored in the version (not only drawn), so the canvas, the export and a share agree. The rule SHALL be one pure function of the widgets after the removal. Applying it when a version is saved from a model answer is not part of this requirement. Undo SHALL return the version before, with its layouts unchanged.

#### Scenario: The first message

- **WHEN** a new empty dashboard gets the message "Monthly revenue by plan"
- **THEN** the model's widgets are added, a version is stored and the changed widgets are highlighted

#### Scenario: A removal

- **WHEN** the model proposes removing two widgets
- **THEN** the panel lists them with Apply, and nothing is removed until the person applies

#### Scenario: A turn is undone

- **WHEN** the person chooses Undo on a turn that changed widgets
- **THEN** the dashboard returns to the version before that turn

#### Scenario: A table and the only Filter removed

- **GIVEN** a Filter at row 0 (h 1) alone in its row, four KPI cards at row 1, charts at rows 2 to 5 and a table at rows 6 to 9
- **WHEN** the person applies the removal of the table and the Filter
- **THEN** the stored version has the KPI cards at row 0 and the charts at rows 1 to 4, in the same columns, the filter bar is gone and no empty band is drawn above the KPI cards

#### Scenario: A widget removed from the middle

- **WHEN** a chart that alone occupies rows 2 and 3 is removed and a table starts at row 4
- **THEN** the table is stored at row 2 and its `col`, `w` and `h` are unchanged

#### Scenario: A gap that was there before a removal

- **GIVEN** rows 4 and 5 hold no widget and a table at rows 8 to 9 is removed
- **WHEN** the removal is applied
- **THEN** rows 4 and 5 close as well as the two rows of the table, the widgets below move up by four, and Undo brings the old layout back

#### Scenario: A removal that empties no row

- **WHEN** a KPI beside another KPI in the same row is removed
- **THEN** no widget moves and the other KPI keeps its place

#### Scenario: Undo after a removal

- **GIVEN** a removal that closed two rows
- **WHEN** the person chooses Undo
- **THEN** the dashboard returns to the version before, with every widget at the `row` it had there

### Requirement: New dashboard

New dashboard SHALL open a draft (`app-navigation`, "A new dashboard is a draft until its first request") with its source chosen as "The source of a draft" says, the message box focused once a source is chosen, and suggestions based on the chosen source's columns (none while no source is chosen). On a draft the panel SHALL show the source picker of "The source of a draft"; choosing a source there SHALL only change the draft's source and SHALL send nothing. On a stored dashboard the panel's select of the source SHALL be shown only while the dashboard has no widget and `GET /dashboards/:id` answers `sourceLocked: false` (the rule of `dashboards-api`, "A dashboard's source can change until it has had a widget"), including when a stored empty dashboard is opened again later; otherwise, after the first widget and for a dashboard whose widgets were all removed again, the panel SHALL show the source as text, so that it never offers a choice the server refuses. Changing it on a stored dashboard SHALL keep the dashboard (its address and history) and SHALL NOT delete and create another. A dashboard SHALL be stored only by its first request; opening or leaving a draft SHALL store nothing. A dashboard stored earlier with no widget SHALL stay listed and can be deleted.

#### Scenario: Choosing a source

- **WHEN** an editor with two sources opens `#/dashboards/new` from the top bar
- **THEN** the panel shows the source picker with no source chosen and the message box disabled, the canvas says what to do next, and nothing is stored

#### Scenario: Suggestions

- **WHEN** a source is chosen on a draft
- **THEN** the panel offers suggestions built from that source's columns, the message box is enabled and focused, and no request is sent

#### Scenario: Leaving empty

- **WHEN** the person leaves a draft without sending a message
- **THEN** no dashboard is stored and the Dashboards page does not list it

#### Scenario: An empty dashboard opened again

- **GIVEN** an empty dashboard, stored earlier, with two sources available
- **WHEN** an editor opens it and chooses the other source
- **THEN** one `PUT` carries the empty document and `sourceId`, the address is the same, and the suggestions are those of the other source

#### Scenario: After the first widget

- **WHEN** the dashboard has a widget
- **THEN** the panel shows the source as text and offers no select

#### Scenario: Emptied again

- **GIVEN** a dashboard that had a widget and was saved empty again (`sourceLocked: true`)
- **WHEN** an editor opens it
- **THEN** the panel shows the source as text and no select

#### Scenario: The server refuses

- **WHEN** the `PUT` answers `409` `source_locked`
- **THEN** the panel says "This dashboard has had a widget, so its source can no longer change." and keeps the old source

### Requirement: Selected-widget scope

A widget SHALL become the scope by a click on its body, Show query or Edit. The selected widget and the scope chip are one state: the card is drawn selected (the shell's own selected state; the fill `accent-wash` is the highlight of a widget changed through the chat only) exactly while the panel shows the chip, and the inspector, when it is open, is on that widget. The panel SHALL show the chip above the message box with the widget's title and a clear control ("Sales by category ×"). The state SHALL be cleared by the chip's × , by a click on the empty canvas (the page around and between the cards, not a card, the filter bar or the inspector) and by Escape (unless a dialog, a menu or a list that has focus takes the key), and clearing it SHALL close the inspector. A message SHALL then change only that widget, with its pinned fields restored. With no widget selected a message MAY add, replace or propose removing any widgets, and a pinned field SHALL still not change.

#### Scenario: Scoped message

- **WHEN** a KPI card is selected and the person writes "Use the average"
- **THEN** only that card changes and the panel lists any pinned paths that were put back

#### Scenario: Clearing the scope

- **WHEN** the person clears the scope chip
- **THEN** the next message is not limited to a widget, the card is no longer drawn selected and an open inspector closes

#### Scenario: Empty canvas and Escape

- **GIVEN** a widget is selected and its chip is shown
- **WHEN** the person clicks the empty canvas, or presses Escape
- **THEN** the chip is gone, the card is not selected and the next message is not limited to a widget

### Requirement: Collapse

The panel SHALL collapse to a 48 px strip with an icon button named "Open Ask AI" that has `aria-expanded="false"`, and show a dot when an answer arrived while collapsed. The choice SHALL be remembered in the browser and the page SHALL work when storage is blocked.

#### Scenario: Collapsed

- **WHEN** the person collapses the panel
- **THEN** the canvas takes the freed width, the strip is 48 px wide, and the width changes over `slow`, `standard` (at once under reduced motion, the content fading in at `fast`)

### Requirement: Inspector overlay

The inspector SHALL be on the right of the canvas and SHALL NOT have a Refine field; the widget's History SHALL stay. The inspector SHALL sit beside the canvas (the canvas shrinks by 400 and its grid goes by the canvas width, six columns from 600 px) while the canvas keeps at least 600 px with it: the window width, minus the Ask AI panel (340 px open, 48 px collapsed, nothing under 1024 px), up to the page's 1400 px maximum, minus the page's 32 px of padding, minus the inspector's 400 px, is 600 or more, which is a window of 1372 px with the panel open and 1080 px with it collapsed. Narrower, and from 640 px, the inspector SHALL overlay the canvas with `shadow-popover`, floating and not modal, and the canvas width SHALL NOT shrink for it. When the inspector sits beside the canvas and the grid has settled after it opened, the selected widget SHALL be scrolled into view (`block: "nearest"`, no more than it takes). The Ask AI panel SHALL NOT collapse by itself when the inspector opens.

#### Scenario: A narrow desktop

- **WHEN** the window is 1280 px wide with the panel open and the person opens the inspector
- **THEN** the inspector floats over the canvas and the canvas keeps its width (1280 - 340 - 32 - 400 is 508, under 600)

#### Scenario: A desktop that has the room

- **WHEN** the window is 1440 px wide with the panel open and the person opens the inspector
- **THEN** the inspector sits beside the canvas, which is 700 px wide with a six-column grid, and the panel stays open

#### Scenario: The edge

- **THEN** at 1372 px with the panel open, and at 1080 px with it collapsed, the inspector sits beside the canvas; one pixel less and it floats

#### Scenario: The widget stays in view

- **WHEN** the inspector opens beside the canvas for a widget that the reflowed grid has pushed below the fold
- **THEN** once the layout has settled the widget is scrolled into view

### Requirement: Accessibility of the panel

The panel SHALL be a `complementary` region named "Ask AI"; the conversation SHALL be a polite live log; the message box SHALL have a label; Enter SHALL send and Shift+Enter add a line.

#### Scenario: A new answer

- **WHEN** an answer arrives
- **THEN** a screen reader announces it without moving focus

### Requirement: A stale conversation

A message sent from an older version of the dashboard SHALL answer `409` `version_changed` and change nothing; the panel SHALL offer to send it again on the new version.

#### Scenario: Two people

- **WHEN** a second person's change was stored after the panel loaded and the first sends a message
- **THEN** the panel says the dashboard changed and offers Send again

### Requirement: Suggestions come from numeric columns

The suggestions of an empty dashboard SHALL be built in code from the column names and types of the source (`suggestPrompts`), with no model call, no prompt and no value from the data. For each table, up to four requests, with the numeric columns (the measures; an id, a redacted column and a column with many distinct text values are not offered) first: the first measure per month when the table has a time column, the second measure (or the first when there is only one) by the first category, then the first measure by the category and the second per month, then "Total <measure>". A request that counts rows ("Number of <table> by <category>", "Number of <table> per month") SHALL be offered only for a table with no measure.

#### Scenario: A table with measures

- **GIVEN** a table with the columns `date`, `plan`, `mrr` and `churned_accounts`
- **THEN** the suggestions are "Mrr per month", "Churned accounts by plan", "Mrr by plan" and "Churned accounts per month", and none counts rows

#### Scenario: A table with no measure

- **GIVEN** a table with a `status` category and a `created_at` timestamp only
- **THEN** the suggestions are "Number of <table> by status", "Number of <table> per month" and "The latest <table>"

### Requirement: The panel as drawn

The expanded panel SHALL have a header 48 px high with "Ask AI" in `title` at the left and the collapse button at the right (`space-4` before the title, `space-3` after the button), under a 1 px `border-default` line. The composer SHALL have `space-4` around it and `space-3` above, a 1 px `border-default` line above it, the message box 72 px high when empty (it grows to 8 lines as before), the placeholder in `text-subtle` and the typed text in `body` (13/20). The composer SHALL show the chosen source as a chip with the source's name (see "The source of a draft"; its look and place are the Designer's, in #523) and, under the box, the visibility note "Visible to everyone with access to this dashboard." in `label` and `text-subtle`. The collapsed panel SHALL be a 48 px strip with one button (the `sparkles` icon, "Open Ask AI") at its top and, when an answer arrived while it was collapsed, an 8 px `accent-fill` dot at that button's top right corner. The measures 340 and 48 stay the designer's measures with no token.

#### Scenario: The composer

- **WHEN** the panel of a dashboard with a source "Sales CRM" is open
- **THEN** the composer shows a chip "Sales CRM", and below the box a line reads "Visible to everyone with access to this dashboard."

#### Scenario: Unread

- **WHEN** an answer arrives while the panel is collapsed
- **THEN** an 8 px dot shows at the top right corner of the "Open Ask AI" button, and it goes when the panel is opened

### Requirement: The empty panel

The panel of a dashboard that has never had a message and has no widget (a draft, or a dashboard stored empty earlier) SHALL show, in the conversation area, the heading "Describe the dashboard you want" in `heading` (pending the token export) and one line in `body` and `text-muted`: "Say what you want to see, in your own words. Paneloom picks the widgets and shows the query behind every number." On a draft the empty state SHALL also say that the dashboard is saved with the first request; its words are the Designer's, in #523. The composer SHALL then show, above the box, the label "Data source" in `label` and `text-muted` and the source picker of "The source of a draft", then the box with the placeholder "Describe the dashboard you want", and the visibility note. The suggestions of "Suggestions come from numeric columns" SHALL stay in the panel under the line as buttons that fill the message box, once a source is chosen. The line SHALL NOT mention ideas on the canvas while the suggestions are in the panel.

#### Scenario: A new dashboard

- **WHEN** an editor opens `#/dashboards/new` and a source is chosen in the draft
- **THEN** the panel shows the heading, the line and the note that the dashboard is saved with the first request, then in the composer "Data source" with the picker, the box and the visibility note, with the suggestions under the line

#### Scenario: After the first message

- **WHEN** the person sends a message
- **THEN** the empty content gives way to the conversation and the composer shows the source chip and the visibility note, as in "The panel as drawn"

### Requirement: The panel says which tables were looked at

When a chat turn's result carries `selection` (`table-selection`), the chat route SHALL return it with the turn and store it in the assistant message's `detail`, and the panel SHALL show one line in the muted text style under that assistant answer, kept after a reload. The model's history SHALL NOT include the line. The texts are:

- `via` `model`: "Looked at {n} of {total} tables: {the first three names, comma separated}{ and {k} more}. To use another table, name it in your message."
- `via` `filter`: "Looked at {n} of {total} tables, matched by name: {…}{ and {k} more}. To use another table, name it in your message."
- `via` `order`: "Looked at the first {n} of {total} tables. Name the table you mean in your message."

Here `n` is the length of `tables`. A turn without `selection`, or with a `selection` whose `tables` is empty (a failed selection), shows no line and no hint. A turn that is a question from the selection step shows the question as any question, with no line. The texts are the Engineer's proposal: the Designer checks them in the built app after merge, and a change is a delta.

#### Scenario: A turn on a large source

- **GIVEN** a source of 184 tables and a turn whose result has `selection` `{ via: "model", tables: ["orders", "customers", "regions", "addresses", "cards", "products", "categories"], total: 184 }`
- **WHEN** the panel shows the turn
- **THEN** under the answer is the line "Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message.", and after a reload it is still there

#### Scenario: A small source

- **WHEN** a turn on a source that fits is shown
- **THEN** there is no such line

#### Scenario: Not in the history

- **WHEN** the next turn is sent
- **THEN** the `<history>` block of the prompt holds the assistant's text without the line

### Requirement: Admins get a hint about views on a large source

When the line above is shown, `total` is at least 50, and the signed-in person is an `admin`, the panel SHALL show one more short sentence in the same muted style right after the line: "Tip for admins: on a database this size, create views for the main questions and give Paneloom's read-only user access to those views only. Fewer, clearer tables give better answers. See “Large databases” in the Paneloom docs." It SHALL carry no link until the docs have a public address. An editor or a viewer SHALL see only the line. The hint SHALL be shown wherever the line is shown, including the first message of a new dashboard (the build of a dashboard is a chat turn). The panel decides this from the stored `selection.total` and the role of the session, and the server sends nothing extra. The text is the Engineer's proposal: the Designer checks it in the built app after merge, and a change is a delta.

#### Scenario: An admin on a large source

- **GIVEN** a turn with `selection.total` `184`
- **WHEN** an admin views the panel
- **THEN** the "Looked at" line and the hint are shown, and the hint has no link

#### Scenario: Not for others

- **WHEN** an editor or a viewer views the same turn
- **THEN** only the "Looked at" line is shown

#### Scenario: A smaller source

- **WHEN** an admin views a turn with `selection.total` `49`
- **THEN** only the "Looked at" line is shown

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

### Requirement: A change carries its widget type

Each change of a chat turn (`ChatChange` of `@paneloom/model`) SHALL carry `type`: the `component` of the widget as validated, one of the catalog component names (`KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`). A replaced widget SHALL carry the type it has after the turn. The chat route SHALL store `type` with each change in the assistant message's `detail.changes` and SHALL return it in `GET /api/v1/dashboards/{id}/chat` and in `POST`, both in `assistant.detail.changes` and in the top-level `changes`. In the API `type` is optional: a message stored before this change has no `type`, and the route SHALL return its `detail` as stored, without filling one in. The model's history SHALL NOT include `type`.

#### Scenario: An added widget

- **WHEN** a chat turn adds the widget "Revenue", a `KpiCard`
- **THEN** the answer of `POST` has `changes` `[{ id, action: "added", title: "Revenue", type: "KpiCard" }]`, and `GET` returns the same change in `detail.changes` of the assistant message

#### Scenario: A replaced widget changes type

- **WHEN** a chat turn replaces the `BarChart` "Sales by category" with a `LineChart` under the same id
- **THEN** its change has `action` `replaced` and `type` `LineChart`

#### Scenario: Kept after Undo

- **GIVEN** a turn that added the `DataTable` "Orders"
- **WHEN** the turn is undone and the page is reloaded
- **THEN** `GET` still returns `type` `DataTable` for that change, although the widget is not on the dashboard

#### Scenario: An older message

- **WHEN** `GET` returns a message stored before this change
- **THEN** its changes have no `type`, and the rest of its `detail` is as stored

### Requirement: An answer fixed by the repair is marked

When the answer of a chat turn that is stored came from the repair attempt (its last trace attempt used a `chat-repair` prompt), the chat route SHALL store `repaired: true` in the assistant message's `detail` and SHALL return it in `GET` and in `POST` `assistant.detail`. This SHALL hold for every stored outcome: `changes`, `clarify`, `message` (whose `detail` is then `{ repaired: true }`) and `propose_remove`. An answer valid at the first attempt SHALL have no `repaired`; `repaired` SHALL never be stored as `false`. A turn whose repair also fails stores nothing, as before. The model's history SHALL NOT include `repaired`, and the trace is still not stored with the message.

#### Scenario: Repaired changes

- **WHEN** the first answer of a turn is not valid and the repair adds the widget "Revenue"
- **THEN** the assistant message's `detail` has `repaired: true` next to `changes`, and after a reload `GET` returns it

#### Scenario: Valid at once

- **WHEN** the first answer of a turn is valid
- **THEN** the assistant message's `detail` has no `repaired`

#### Scenario: A repaired message outcome

- **WHEN** the first answer is not valid and the repair answers with words only (`message`)
- **THEN** the assistant message has `detail` `{ repaired: true }`

#### Scenario: The repair fails too

- **WHEN** the first answer and the repair are both not valid
- **THEN** the answer is `failed` and no message is stored

### Requirement: The panel reads the widget type and the repair

`ChatChangeRow` of the design system SHALL gain the optional `type` (a catalog component name). The panel SHALL fill it for each change row of an answer and for each widget of a removal proposal: with the stored `type` when it is a catalog component name, otherwise with the `component` of the widget of that id on the dashboard the panel shows, otherwise not at all, so that the redesigned row leaves its 16 px icon slot empty. The panel SHALL keep the message's `repaired` with the answer; a message without it has no repair line. `repaired` stays stored for every outcome, but the repair line ("Fixed an invalid answer before saving") is for an answer with changes only: the chat redesign SHALL NOT draw it on a clarifying question, a plain message or a removal proposal, whose repair fixes only the shape of the answer. This change SHALL NOT draw anything new: the icon and the repair line come with the chat redesign, and until then the summary rows look as before.

#### Scenario: A stored type

- **WHEN** the panel shows a change with `type` `LineChart`
- **THEN** its row has `type` `LineChart`, whatever the dashboard holds

#### Scenario: An older row whose widget is there

- **GIVEN** a change stored without `type` whose widget id is a `BarChart` on the shown dashboard
- **WHEN** the panel shows the answer
- **THEN** the row has `type` `BarChart`

#### Scenario: An older row whose widget is gone

- **GIVEN** a change stored without `type` whose widget is no longer on the dashboard
- **WHEN** the panel shows the answer
- **THEN** the row has no `type`

#### Scenario: Rows look as before

- **WHEN** the panel shows an answer with `repaired: true` and changes with `type`
- **THEN** the summary shows the same action words and titles as before, with no icon and no repair line

#### Scenario: The repair line is for changes only

- **GIVEN** answers with `repaired: true` of outcome `changes`, `clarify`, `message` and `propose_remove`
- **WHEN** the redesigned panel draws them
- **THEN** only the answer with changes shows the repair line

#### Scenario: A removal row with a stored type

- **WHEN** the panel shows a removal proposal whose widget has the stored `type` `KpiCard`
- **THEN** its row has `type` `KpiCard`, whether or not the widget is still on the dashboard

#### Scenario: An older removal row

- **GIVEN** a removal proposal stored without `type`
- **WHEN** the panel shows it
- **THEN** a row whose widget is on the shown dashboard takes its `component`, and a row whose widget is gone has no `type`

### Requirement: A removal proposal carries its widget types

Each widget of a `propose_remove` answer SHALL carry `type`: the `component` of the widget on the dashboard when the answer is stored, one of the catalog component names. The chat route SHALL store it with each entry of the assistant message's `detail.widgets` (next to `id` and `title`) and SHALL return it in `GET /api/v1/dashboards/{id}/chat` and in `POST` `assistant.detail.widgets`. It SHALL be kept after the removal is applied. In the API `type` is optional: a proposal stored before this change has none, and the route SHALL return its `detail` as stored. The model's history SHALL NOT include `type`. The removal proposal UI is out of scope.

#### Scenario: A proposed removal

- **WHEN** a turn proposes removing the `BarChart` "Sales by category"
- **THEN** `detail.widgets` of the answer is `[{ id, title: "Sales by category", type: "BarChart" }]` in `POST` and in `GET`

#### Scenario: Kept after the removal

- **GIVEN** a removal proposal that was applied, so its widgets are not on the dashboard
- **WHEN** the page is reloaded
- **THEN** `GET` still returns `type` for each widget of the proposal

#### Scenario: An older proposal

- **WHEN** `GET` returns a removal proposal stored before this change
- **THEN** its widgets have no `type`, and the rest of its `detail` is as stored

### Requirement: A row title names the widget

The title of a change row and of a removal row SHALL be the widget's name, by one rule: the `title` prop when it is a non-empty string; otherwise, for a `Filter` (which has no `title`), its `label` when it is a non-empty string; otherwise the component type name (exactly the names the canvas `titleOf` uses today: `KpiCard` "KPI", `LineChart` "Line chart", `BarChart` "Bar chart", `DataTable` "Data table", `Filter` "Filter"). The widget id SHALL NOT be a title. The same rule SHALL hold in `chatTurn` (`ChatChange.title`), in the chat route's `detail.widgets[].title` of a `propose_remove` answer, and in the panel's lines for restored fields. The rule is the one the canvas already uses for a card's name.

A row stored before this change is not migrated (the route returns `detail` as stored), but the panel SHALL NOT show an id as a title: when a stored row title equals its widget id, the panel shows the title or label (by the rule above) of the live widget from the shown dashboard if that widget is there, else the type name of the row's stored `type` if it has one, else the stored text. The title is display text only; it is not part of the model's history, so no prompt text changes.

#### Scenario: A filter added by chat

- **WHEN** a turn adds a `Filter` with `label` "Channel" and the widget id `filter_channel`
- **THEN** the change is `{ id: "filter_channel", action: "added", title: "Channel", type: "Filter" }`

#### Scenario: A filter removal

- **WHEN** a turn proposes removing the `Filter` with `label` "Category"
- **THEN** `detail.widgets` of the answer is `[{ id: "filter_category", title: "Category", type: "Filter" }]`

#### Scenario: No title and no label

- **WHEN** a turn adds a `KpiCard` without `title`, and a `Filter` without `label`
- **THEN** their change titles are the type names, never their ids

#### Scenario: An older row whose widget is on the dashboard

- **GIVEN** a change row stored with the title "filter_channel" and the widget `filter_channel` on the shown dashboard with `label` "Channel"
- **WHEN** the panel shows it
- **THEN** it shows "Channel"

#### Scenario: An older row whose widget is gone

- **GIVEN** a removal row stored with the title "filter_category" and `type` "Filter", and no such widget on the shown dashboard
- **WHEN** the panel shows it
- **THEN** it shows "Filter"

#### Scenario: An older row without type and without widget

- **GIVEN** a row stored with the title "w_1", no `type`, and no such widget on the dashboard
- **WHEN** the panel shows it
- **THEN** it shows "w_1", as stored
