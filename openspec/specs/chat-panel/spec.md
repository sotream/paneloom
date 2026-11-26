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

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today. A removal SHALL happen only when the person applies the proposal.

#### Scenario: The first message

- **WHEN** a new empty dashboard gets the message "Monthly revenue by plan"
- **THEN** the model's widgets are added, a version is stored and the changed widgets are highlighted

#### Scenario: A removal

- **WHEN** the model proposes removing two widgets
- **THEN** the panel lists them with Apply, and nothing is removed until the person applies

#### Scenario: A turn is undone

- **WHEN** the person chooses Undo on a turn that changed widgets
- **THEN** the dashboard returns to the version before that turn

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

While no source is chosen the message box SHALL be disabled (see "Message box") and the source picker SHALL be the primary element of the composer. The picker SHALL list the last used source first, without choosing it, then the others. The last used source SHALL be remembered in browser storage only to order the picker: it is the source of the last dashboard stored or moved to another source in this browser, and a remembered source the picker does not list is ignored.

With no source at all, the picker SHALL offer "Add source" to an admin. It SHALL open a modal with the ways of the Sources page's "Add source": connecting a database (the Connect dialog) and uploading a CSV. A source added there SHALL be stored in Sources at once, by the same calls as on the Sources page, and SHALL stay there when the draft is left; it SHALL be chosen in the draft. An editor who is not an admin cannot add a source (`roles`, "The app follows the role"): with no source the picker SHALL offer no "Add source" and the panel SHALL show the line "Ask an admin to connect a database or upload a CSV file."

The chosen source SHALL always be visible as a chip in the chat, on a draft and on a stored dashboard. No message SHALL be sent without a chosen source, as `POST /api/v1/dashboards` requires `sourceId`. The look of the three states (no source, sources but none chosen, one chosen), of the picker and of the chip is the Designer's, in #523; this requirement states the behaviour only.

#### Scenario: Exactly one source

- **WHEN** an editor whose picker lists one source "Shop" opens `#/dashboards/new`
- **THEN** "Shop" is chosen, its chip shows, and the message box is enabled

#### Scenario: Opened from a source

- **WHEN** an editor with three sources presses "Create dashboard on CRM" on the Sources page
- **THEN** the draft has "CRM" chosen and its chip shows

#### Scenario: Several sources, none chosen

- **GIVEN** three sources, and "Shop" was the source of the last dashboard stored in this browser
- **WHEN** an editor opens `#/dashboards/new` from the top bar
- **THEN** no source is chosen, the message box is disabled, the picker lists "Shop" first without choosing it, and no chip shows a source

#### Scenario: A remembered source that is gone

- **GIVEN** the remembered last used source was deleted or the caller lost access to it
- **WHEN** an editor opens a draft with two sources
- **THEN** the picker lists the two sources, neither is chosen, and the remembered id is not offered

#### Scenario: No source, an admin

- **WHEN** an admin with no source opens `#/dashboards/new` and chooses "Add source" in the picker, then uploads a CSV "orders.csv"
- **THEN** the source is stored and listed on Sources, it is chosen in the draft with its chip, and the message box is enabled

#### Scenario: The added source outlives the draft

- **WHEN** an admin adds a source from a draft's picker and leaves the draft without sending
- **THEN** no dashboard is stored and the source is still listed on Sources

#### Scenario: No source, an editor

- **WHEN** an editor who is not an admin, with no source, opens `#/dashboards/new`
- **THEN** the picker offers no "Add source", the panel shows "Ask an admin to connect a database or upload a CSV file.", and the message box is disabled
