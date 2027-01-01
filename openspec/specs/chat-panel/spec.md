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

Each turn (the person's request and the answer to it) SHALL be one group. The person's message SHALL sit on the right in a bubble on `surface-sunken`. The AI's answer SHALL be plain text with no frame, no avatar and no mark. The rhythm SHALL be: 10 px between the request and its answer, 6 px between the parts inside an answer, 24 px between turns (the designer's measures, with no token).

An answer with changes SHALL show, top to bottom: its text, the change rows ("A change row"), the line "Fixed an invalid answer before saving." only when the message has `repaired` and its outcome is `changes` (its own line, `caption`, `text-subtle`, no icon), then the notes on how the answer was made ("Notes on how the answer was made"), then the actions line ("The actions line"). An answer SHALL NOT show steps: no pulsing dot and no check after the answer, and no "Read your request", "Built and checked" or "Saved version" line.

Type and measures:

- the text of a message (the person's and the AI's) SHALL be in `body` (13/20);
- the log SHALL have 16 px of padding on every side (`space-4`);
- a change row SHALL be as "A change row" says.

A new message SHALL appear with a fade plus a 4 px rise (`base`, `enter`); under reduced motion only the fade stays, at `fast`.

#### Scenario: Hovering a summary row

- **WHEN** the person hovers the row "Sales by category" in an answer's change rows
- **THEN** that widget shows a 2 px `border-strong` border and no wash, the row shows `surface-hover`, and both go back when the pointer leaves

#### Scenario: Focusing a summary row

- **WHEN** the person moves keyboard focus to the row "Sales by category"
- **THEN** that widget is in `peek` until focus leaves the row, the row shows `surface-hover` and its focus ring, and focus stays on the row

#### Scenario: A change still washes

- **WHEN** a chat turn changes "Sales by category"
- **THEN** that widget shows the wash once its new data is shown, holds it 1200 ms and loses it over `--motion-duration-slow`, whether or not a row is hovered

#### Scenario: Text sizes

- **WHEN** the panel shows a message and an answer with the row "Revenue by country" added
- **THEN** the message text is 13 px with a 20 px line, the row's title is `body`, the log has 16 px of padding on all four sides, and "added" is `label` and `text-muted`

#### Scenario: A clarifying question

- **WHEN** the model asks "There is no "region" column. Which one did you mean?" with the options city and channel
- **THEN** the panel shows two buttons, and choosing one posts it to the history as a normal message

#### Scenario: Rhythm

- **WHEN** the panel shows two turns, each with a request and an answer with a text and rows
- **THEN** the gap between a request and its answer is 10 px, between the parts of an answer 6 px, and between the two turns 24 px, and the AI's text has no frame or mark

#### Scenario: No steps after the answer

- **WHEN** the panel shows a settled answer with changes
- **THEN** it has no steps list, no pulsing dot and no check

#### Scenario: The repair line

- **WHEN** the panel shows an answer with changes and `repaired: true`
- **THEN** the line "Fixed an invalid answer before saving." shows after the rows in `caption` and `text-subtle`, on its own line with no icon, before the actions line

### Requirement: Message box

The box SHALL grow to 8 lines (160 px), then scroll. It SHALL have an arrow send button inside the field. The panel SHALL NOT show the source as a chip, a "Source: <name>" line or any other text under or above the box: the source is shown in the meta line under the dashboard's title (`app-navigation`, "Dashboard page header"). A message box SHALL only be shown with a source chosen: a draft always has one while the person has a source (see "The source of a draft"), and with no source the start screen shows the data step and no box (`dashboard-start-screen`, "The data step").

The send button SHALL have three looks, set by the box's state:

- Empty (the message is empty or only whitespace): no plate, the arrow in `border-strong`. It SHALL carry `aria-disabled="true"` (not the `disabled` attribute, so it stays focusable), show `cursor: not-allowed`, and have no hover change, no press scale and no icon gesture; a click or Enter on it SHALL send nothing. Its tooltip SHALL say "Type a request".
- Something to send: a plate of `surface-action-soft` with the arrow in `icon-default`. On hover and on keyboard focus the plate SHALL be `surface-action-soft-hover` and the arrow SHALL lift 2 px and return (the arrow's own gesture). Its tooltip SHALL say "Send".
- A turn is running (the first request's store included): the button is Stop ("The Stop button").

The conversation of a dashboard that is still loading is not a turn: until it has loaded the button SHALL look as for an empty box, with `aria-disabled="true"` and the tooltip "Waiting for the answer", and send nothing. The reason text SHALL come from one function of the box's state, so a further reason can be added without changing the button. The design-system `MessageBox` SHALL have no `noSource` and no `source` prop (the no-source reason and its pending words of #523 go), and SHALL take an optional `leading` node drawn inside the field at its bottom left (the source trigger of the start screen) and an optional caption (absent on the start screen). The placeholder SHALL stay `text-subtle`. The old filled button (`surface-inverse`, `surface-inverse-disabled`, `surface-inverse-hover`) is gone from the message box.

A person who can read the conversation but not send to it (a viewer, or an editor whose access to the dashboard or its source does not allow sending) SHALL see no box: in its place the panel footer SHALL show the line "You can view this conversation but can’t send messages." (with a typographic apostrophe, U+2019, in "can’t").

#### Scenario: A long message

- **WHEN** the person types ten lines
- **THEN** the box is 160 px high and scrolls, and the send button stays inside the field

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard that has a conversation
- **THEN** the panel shows the log, no box named "Message to Ask AI" and the line "You can view this conversation but can’t send messages."

#### Scenario: An empty box

- **WHEN** a source is chosen and the message box is empty, or holds only spaces and line breaks
- **THEN** the send button has `aria-disabled="true"`, no plate, an arrow in `border-strong`, its tooltip says "Type a request", and clicking it or pressing Enter in the box calls nothing

#### Scenario: No source chosen

- **GIVEN** an editor with no source, and a message carried in the tab's memory from an earlier draft
- **WHEN** the editor opens `#/dashboards/new`
- **THEN** no message box is shown (the start screen shows the data step), nothing can be sent, and the carried message is still in the tab's memory for the next draft that has a source

#### Scenario: A turn is running

- **WHEN** a turn is running and the box holds a message
- **THEN** the send button is the Stop button (its tooltip and `aria-label` say "Stop"), the text stays editable, and pressing Enter in the box sends nothing

#### Scenario: Focus reaches the disabled button

- **WHEN** the person tabs to the send button of an empty box with a source chosen
- **THEN** it takes focus, shows the focus ring, and its tooltip "Type a request" is shown

#### Scenario: A message is typed

- **WHEN** a source is chosen and the person types a character that is not whitespace
- **THEN** the button has no `aria-disabled`, its plate is `surface-action-soft` with the arrow in `icon-default`, on hover the plate is `surface-action-soft-hover` and the arrow lifts 2 px and returns, and its tooltip says "Send"

#### Scenario: No hover or gesture while disabled

- **WHEN** the pointer is over the send button of an empty box
- **THEN** it has no plate and none appears, it does not scale while pressed, and its arrow does not move

#### Scenario: Keyboard focus on a button that can send

- **WHEN** the person tabs to the send button while there is something to send
- **THEN** the plate is `surface-action-soft-hover`, the arrow lifts 2 px and returns, and the focus ring is shown

#### Scenario: No source under the composer

- **WHEN** the panel of a dashboard on "Sales CRM" with widgets is open
- **THEN** the composer shows no "Sales CRM" chip and no "Source:" line, and the meta line under the title starts with "Sales CRM"

### Requirement: One conversation builds and edits

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today, with its layout computed by the row rules: `modelLayout` when the dashboard had no widget other than a `Filter`, `mergeLayout` otherwise (`layout-rules` "A layout from the model" and "A widget added or changed later"), so the stored layout has no empty row. A removal SHALL happen only when the person applies the proposal. When a removal is applied, the version it stores SHALL have its layout in rows: the layout is read with `layoutRows`, the removed widgets leave their rows, a row left empty goes, a row that lost a widget takes the default widths and keeps its height when that is at least the default height of the types left in it (otherwise it takes that default), every other row keeps its widths and height, and the result is written with `toLayout`, so no empty row is left, the ones that were already empty before included. A `Filter` that goes with the removal because all its targets were removed counts as removed; a `Filter` that stays with fewer targets moves nothing. The layout SHALL be stored in the version (not only drawn), so the canvas, the export and a share agree. The rule SHALL be one pure function of the widgets after the removal (`withoutWidgets`, the function "Remove widget" of the inspector also uses). A version saved from a model answer is stored in rows as well (see `generation-api` "A version saved from a model answer has no empty row"). Undo SHALL return the version before, with the layout last saved in it (`dashboard-versions` "A layout change adds no version").

#### Scenario: The first message

- **WHEN** a new empty dashboard gets the message "Monthly revenue by plan"
- **THEN** the model's widgets are added in rows with the default sizes, a version is stored and the changed widgets are highlighted

#### Scenario: A removal

- **WHEN** the model proposes removing two widgets
- **THEN** the panel lists them as change rows with no action word and, only if this is the latest answer, the button "Remove 2 widgets", and nothing is removed until the person presses it

#### Scenario: A turn is undone

- **WHEN** the person chooses Undo on a turn that changed widgets
- **THEN** the dashboard returns to the version before that turn, with the layout last saved in it

#### Scenario: A table and the only Filter removed

- **GIVEN** a Filter at row 0 (h 1) alone in its row, four KPI cards at row 1 (h 2), two charts at row 3 (h 4) and a table at row 7 (h 5)
- **WHEN** the person applies the removal of the table and the Filter
- **THEN** the stored version has the KPI cards at row 0 and the charts at row 2, with the same widths and heights, the filter bar is gone and no empty band is drawn above the KPI cards

#### Scenario: A widget removed from the middle

- **WHEN** a chart that alone occupies rows 2 to 5 is removed and a table starts at row 6
- **THEN** the table is stored at row 2 and its width and height are unchanged

#### Scenario: A gap that was there before a removal

- **GIVEN** rows 4 and 5 hold no widget and a table at rows 8 to 12 is removed
- **WHEN** the removal is applied
- **THEN** rows 4 and 5 close as well as the rows of the table, the widgets below move up, and Undo brings the old layout back

#### Scenario: A removal that empties no row

- **WHEN** a KPI card in a row of three KPI cards is removed
- **THEN** no other row moves or changes, and the two KPI cards left share their row at 6 and 6 with the same height

#### Scenario: Undo after a removal

- **GIVEN** a removal that closed two rows
- **WHEN** the person chooses Undo
- **THEN** the dashboard returns to the version before, with every widget at the `row` it had there

#### Scenario: A change that leaves a gap

- **WHEN** the model's change replaces a chart and its answer leaves rows 2 and 3 empty with a table at row 4
- **THEN** the stored version has no empty row and the panel shows the stored dashboard

#### Scenario: A change closes an old gap

- **GIVEN** the stored dashboard has an empty row 5
- **WHEN** a message stores a change to a widget in row 0
- **THEN** the stored version has no empty row and Undo returns the version before with the gap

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

### Requirement: Selected-widget scope

A widget SHALL become the scope by a click on its body, Show query or Edit. The selected widget and the scope chip are one state: the card is drawn selected (the shell's own selected state; the fill `accent-wash` is the highlight of a widget changed through the chat only) exactly while the panel shows the chip, and the inspector, when it is open, is on that widget. The panel SHALL show the chip above the message box: the widget's type glyph (16 px, the icon of its type as a change row draws it: `hash`, `chart-line`, `chart-bar`, `table-2`, `funnel`), its title and a clear control ("▤ Sales by category ×"). A click on the glyph or the title SHALL scroll the canvas so that the widget is in view (`block: "nearest"`, no smooth scroll under reduced motion) and peek it for about 1 s (the widget is selected, and "Peek" of `widget-shell` lets `selected` win, so the visible result is the scroll); it SHALL NOT clear or change the selection. On hover the chip's border SHALL become `text-muted`. The field's placeholder with a widget selected SHALL stay "Describe a change to this widget". The state SHALL be cleared by the chip's × , by a click on the empty canvas (the page around and between the cards, not a card, the filter bar or the inspector) and by Escape (unless a dialog, a menu or a list that has focus takes the key), and clearing it SHALL close the inspector. A message SHALL then change only that widget, with its pinned fields restored. A request to remove it ("A removal asked for with a widget selected") gets the usual removal proposal for that widget, and a request to add a widget or to change another one SHALL be refused, and the refusal SHALL be the fixed sentence of "A refusal with a widget selected" (it tells the person to clear the selection with × and ask again). With no widget selected a message MAY add, replace or propose removing any widgets, and a pinned field SHALL still not change. When the selected widget leaves the dashboard (Undo, a version restored from History, a removal), the chip SHALL go with no message. A request already sent SHALL keep its widget when the selection changes afterwards. A request to add a widget sent while one is selected SHALL get a text answer and no extra button.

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

#### Scenario: The chip

- **WHEN** a `BarChart` "Sales by category" is selected
- **THEN** the chip above the box shows the `chart-bar` glyph at 16 px, "Sales by category" and a ×, and the placeholder says "Describe a change to this widget"

#### Scenario: Chip click

- **WHEN** the person clicks the glyph or the title of the chip while the widget is out of view
- **THEN** the canvas scrolls to the widget, the widget stays selected and the chip stays

#### Scenario: Chip hover

- **WHEN** the pointer is on the chip
- **THEN** its border is `text-muted`

#### Scenario: The widget leaves

- **GIVEN** a widget is selected and its chip is shown
- **WHEN** Undo, a restore from History or a removal takes the widget off the dashboard
- **THEN** the chip goes and no message is shown

#### Scenario: A request keeps its widget

- **GIVEN** a request was sent with "Sales by category" selected and is running
- **WHEN** the person selects another widget or clears the selection
- **THEN** the running request is still for "Sales by category"

#### Scenario: Adding while a widget is selected

- **WHEN** a widget is selected and the person asks to add a new chart
- **THEN** the answer is a text, the fixed sentence of "A refusal with a widget selected" when it is a refusal, and there is no extra button

#### Scenario: Remove with a selection

- **GIVEN** the widget "Sales by category" is selected
- **WHEN** the person writes "remove"
- **THEN** the panel shows one removal row for "Sales by category" and the button "Remove 1 widget", and nothing is removed until it is pressed

#### Scenario: Add with a selection

- **GIVEN** a widget is selected
- **WHEN** the person writes "add a table of orders by month"
- **THEN** nothing is added, and the answer is the fixed sentence "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit."

### Requirement: Collapse

The panel SHALL collapse to a 48 px strip with an icon button named "Open Ask AI" that has `aria-expanded="false"`, and show a mark on its button in two cases. While the AI works, the mark SHALL be the working dots (`ask-ai-panel-states`, "The working dots": three 4 px `accent-fill` dots, 2 px apart, fading in turn, still under reduced motion), in the button's top right corner on a small plate of `surface-default` with radius 5 and padding 3. When an answer, or an error, arrived while it was collapsed (not after Stop), the mark SHALL be one filled 8 px `accent-fill` dot in the same corner, still (the unread dot). The two differ by shape, not only by motion: three small dots mean "working", one dot always means "unread". The unread dot goes when the panel is opened. Under 1024 px the same two marks show on the "Ask AI" button that opens the sheet. The choice SHALL be remembered in the browser and the page SHALL work when storage is blocked.

#### Scenario: Collapsed

- **WHEN** the person collapses the panel
- **THEN** the canvas takes the freed width, the strip is 48 px wide, and the width changes over `slow`, `standard` (at once under reduced motion, the content fading in at `fast`)

#### Scenario: Collapsed and working

- **WHEN** the panel is collapsed and the AI works on a request
- **THEN** the "Open Ask AI" button has the three working dots (4 px, `accent-fill`, 2 px apart, fading in turn) at its top right corner on a `surface-default` plate of radius 5 and padding 3

#### Scenario: Collapsed and an error

- **WHEN** a request fails while the panel is collapsed
- **THEN** the button has the still unread dot, and it goes when the panel is opened

#### Scenario: Working and unread read apart

- **WHEN** the working dots and the unread dot are compared in a build
- **THEN** the working mark is three 4 px dots on a plate and the unread mark is one 8 px dot, in the same corner of the button

#### Scenario: Reduced motion

- **GIVEN** the person prefers reduced motion
- **WHEN** the panel is collapsed and the AI works
- **THEN** the three dots are drawn and do not animate, and they still differ from the unread dot by shape

#### Scenario: Collapsed and stopped

- **WHEN** the panel is collapsed and a request is stopped (by Stop, before the panel was collapsed, or by the person in the sheet)
- **THEN** no unread dot shows

### Requirement: Inspector overlay

The inspector SHALL be at the right and have no Refine field; the widget's History stays. It SHALL sit beside the canvas while the canvas keeps 600 px with it: window, minus the Ask AI panel (340 px, 48 collapsed, 0 under 1024), minus 48 px padding, minus 400 is 600 or more (from 1388 px open, 1096 collapsed). The canvas then gives up only what is covered (`canvas`). Narrower, from 640 px, it floats over the canvas with `shadow-popover`, not modal.

#### Scenario: A narrow desktop

- **WHEN** the window is 1280 px wide with the panel open and the person opens the inspector
- **THEN** the inspector floats over the canvas and the canvas keeps its width (1280 - 340 - 48 - 400 is 492, under 600)

#### Scenario: A desktop that has the room

- **WHEN** the window is 1440 px wide with the panel open and the person opens the inspector
- **THEN** the inspector sits beside the canvas, which is 652 px wide, a row of four KPI cards is drawn in two lines of two, and the panel stays open

#### Scenario: The edge

- **WHEN** the person opens the inspector at the edge widths
- **THEN** at 1388 px with the panel open, and at 1096 px with it collapsed, the inspector sits beside the canvas; one pixel less and it floats

#### Scenario: The widget stays in view

- **WHEN** the inspector opens beside the canvas for a widget that the redrawn rows have pushed below the fold
- **THEN** once the layout has settled the widget is scrolled into view

### Requirement: Accessibility of the panel

The panel SHALL be a `complementary` region named "Ask AI"; the conversation SHALL be a polite live log; the message box SHALL have a label; Enter SHALL send and Shift+Enter add a line.

#### Scenario: A new answer

- **WHEN** an answer arrives
- **THEN** a screen reader announces it without moving focus

### Requirement: A stale conversation

A message sent from an older version of the dashboard SHALL answer `409` `version_changed` and change nothing. The panel SHALL then load the new version of the dashboard at once, so that the canvas shows what changed, and SHALL NOT send the message again by itself. It SHALL put the request back into the field (as "A request that did not reach a result comes back" says) and show, under the person's bubble, the text "The dashboard changed meanwhile, so your message was not sent. It’s back in the field." and a `Button` of size `s`, variant secondary, "Send again". "Send again" SHALL send the request of the bubble on the version the panel now holds ("Retry and Send again send the request of the bubble"). It SHALL NOT reload and send in one step.

#### Scenario: Two people

- **WHEN** a second person's change was stored after the panel loaded and the first sends a message
- **THEN** the canvas shows the new version, the panel says "The dashboard changed meanwhile, so your message was not sent. It’s back in the field.", the message is in the field, the person's bubble stays, and "Send again" is offered; nothing is sent until it is pressed

#### Scenario: Send again

- **GIVEN** the panel has shown the text above and loaded the new version
- **WHEN** the person presses "Send again"
- **THEN** the request is sent with the new version as its base, the field is cleared as on any send, and the working line is shown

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

The expanded panel SHALL have a header 48 px high with "Ask AI" in `title` at the left and the collapse button at the right (`space-4` before the title, `space-3` after the button), under a 1 px `border-default` line. The composer SHALL have `space-4` around it and `space-3` above, a 1 px `border-default` line above it, the message box 72 px high when empty (it grows to 8 lines as before), the placeholder in `text-subtle` and the typed text in `body` (13/20). The composer SHALL show no source (no chip and no "Source:" line, see "Message box") and, under the box, the visibility note "Visible to everyone with access to this dashboard." in `label` and `text-subtle`. The collapsed panel SHALL be a 48 px strip with one button (the `sparkles` icon, "Open Ask AI") at its top and the working dots (on a plate) at that button's top right corner while the AI works, or one 8 px `accent-fill` dot when an answer or an error arrived while it was collapsed, as "Collapse" says. The measures 340 and 48 stay the designer's measures with no token.

#### Scenario: The composer

- **WHEN** the panel of a dashboard with a source "Sales CRM" is open
- **THEN** the composer shows no "Sales CRM" chip, and below the box a line reads "Visible to everyone with access to this dashboard."

#### Scenario: Unread

- **WHEN** an answer, or an error, arrives while the panel is collapsed
- **THEN** an 8 px still dot shows at the top right corner of the "Open Ask AI" button, and it goes when the panel is opened

### Requirement: The empty panel

The Ask AI panel SHALL NOT be shown on the start screen (`dashboard-start-screen`, "When the start screen shows"), so the panel has no empty state of its own: it SHALL show no illustration (no `paneloom-08`), no heading "Describe the dashboard you want", no "Say what you want to see…" line, no "This dashboard is saved with your first request." line, no "Data source" label, no source picker and no suggestions. The ideas are on the canvas: on the start screen under the field, and on "Start from an idea" for a dashboard with a conversation and no widget. The panel of a dashboard with no widget and a conversation SHALL show its conversation, as any panel.

#### Scenario: A new dashboard

- **WHEN** an editor opens `#/dashboards/new` and a source is chosen in the draft
- **THEN** there is no Ask AI panel, and the start screen shows the heading, the line, the field and the idea cards

#### Scenario: After the first message

- **WHEN** the person sends the first message from the start screen
- **THEN** the panel appears with that message and the running answer, with no heading, illustration, suggestions or source picker in it, and the composer shows the box and the visibility note

### Requirement: The panel says which tables were looked at

When a chat turn's result carries `selection`, the chat route SHALL return and store it in `detail`, and the panel SHALL show under the answer the muted line of "The words of the looked-at line", kept after a reload. No line SHALL show without `selection`, with empty `tables`, or when `total` is 1. The model's history SHALL NOT include the line.

#### Scenario: A turn on a large source

- **GIVEN** a source of 184 tables and a turn whose result has `selection` `{ via: "model", tables: ["orders", "customers", "regions", "addresses", "cards", "products", "categories"], total: 184 }`
- **WHEN** the panel shows the turn
- **THEN** under the answer is the line "Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message.", and after a reload it is still there

#### Scenario: A small source

- **WHEN** a turn on a source that fits is shown, or one whose `selection` has `total` 1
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

`ChatChangeRow` of the design system SHALL have the optional `type` (a catalog component name). The panel SHALL fill it for each change row of an answer and for each widget of a removal proposal: with the stored `type` when it is a catalog component name, otherwise with the `component` of the widget of that id on the dashboard the panel shows, otherwise not at all, so that the row leaves its 16 px icon slot empty. The panel SHALL keep the message's `repaired` with the answer; a message without it has no repair line. `repaired` stays stored for every outcome, but the repair line ("Fixed an invalid answer before saving.") is for an answer with changes only: the panel SHALL NOT draw it on a clarifying question, a plain message or a removal proposal, whose repair fixes only the shape of the answer.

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
- **THEN** each row draws its type icon (16 px, `icon-muted`), its title and its action word, and the repair line is drawn once, after the rows

#### Scenario: The repair line is for changes only

- **GIVEN** answers with `repaired: true` of outcome `changes`, `clarify`, `message` and `propose_remove`
- **WHEN** the panel draws them
- **THEN** only the answer with changes shows the repair line

#### Scenario: A removal row with a stored type

- **WHEN** the panel shows a removal proposal whose widget has the stored `type` `KpiCard`
- **THEN** its row has `type` `KpiCard`, whether or not the widget is still on the dashboard

#### Scenario: An older removal row

- **GIVEN** a removal proposal stored without `type`
- **WHEN** the panel shows it
- **THEN** a row whose widget is on the shown dashboard takes its `component`, and a row whose widget is gone has no `type`

### Requirement: A removal proposal carries its widget types

Each widget of a `propose_remove` answer SHALL carry `type`: the `component` of the widget on the dashboard when the answer is stored, one of the catalog component names. The chat route SHALL store it with each entry of the assistant message's `detail.widgets` (next to `id` and `title`) and SHALL return it in `GET /api/v1/dashboards/{id}/chat` and in `POST` `assistant.detail.widgets`. It SHALL be kept after the removal is applied. In the API `type` is optional: a proposal stored before this change has none, and the route SHALL return its `detail` as stored. The model's history SHALL NOT include `type`.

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

The title of a change row and of a removal row SHALL be the widget's name, by one rule: the `title` prop when it is a non-empty string; otherwise, for a `Filter` (which has no `title`), its `label` when it is a non-empty string; otherwise the component type name (the names of the canvas `titleOf`, "Table" for a `DataTable`; this change renames "Data table" to "Table" in the canvas, the chat and `widgetTitle`: `KpiCard` "KPI", `LineChart` "Line chart", `BarChart` "Bar chart", `DataTable` "Table", `Filter` "Filter"). The widget id SHALL NOT be a title. The same rule SHALL hold in `chatTurn` (`ChatChange.title`), in the chat route's `detail.widgets[].title` of a `propose_remove` answer, and in the panel's lines for restored fields. The rule is the one the canvas already uses for a card's name.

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

### Requirement: The working line

While a turn is running (from the send until the answer or the failure, the first request's store included) the panel SHALL show, in the AI's place under the person's bubble, one status line: the working dots ("The working dots") and the words "Working on your request" in `label` (12/16) and `text-muted`. It SHALL NOT show made-up stages or a list of steps, and no single pulsing dot.

#### Scenario: The first seconds

- **WHEN** a turn starts
- **THEN** one line shows the three working dots and "Working on your request" in `label` and `text-muted`, with no counter and no list of steps

### Requirement: The working counter

From 5 s after the send the working line SHALL end with a counter, in `label` and `text-subtle` (the words stay `text-muted`),: "· 12 s", and from one minute "· 1 min 5 s" (minutes and seconds, no hours, no leading zero), updated every second. The counter SHALL be hidden from assistive technology, so that the polite live log does not read it on every tick.

#### Scenario: The counter

- **WHEN** the turn has run for 4 s, then for 12 s, then for 65 s
- **THEN** the line has no counter, then ends with "· 12 s" in `text-subtle`, then "· 1 min 5 s"

### Requirement: The local model line

When the model provider is `ollama` (`model.provider` of the settings), the panel SHALL show from about 10 s after the send a second line under the working line: "Using a free local model, so answers can take a while." in `caption` and `text-subtle`. It SHALL NOT be shown for an API provider, nor before 10 s.

#### Scenario: A local model

- **GIVEN** the provider is `ollama`
- **WHEN** the turn has run for 10 s
- **THEN** the second line shows in `caption` and `text-subtle`

#### Scenario: An API provider

- **GIVEN** the provider is not `ollama`
- **WHEN** a turn has run for 30 s
- **THEN** there is no second line

### Requirement: The field while the AI works

The field SHALL stay available while the AI works. Everything typed in it SHALL be one draft, and Enter SHALL do nothing (Shift+Enter adds a line). The Undo of the previous change SHALL be disabled while the AI works, with the tooltip "Wait for the answer".

#### Scenario: Typing while it works

- **WHEN** the AI works and the person types "also by month", presses Enter, then types more after Shift+Enter
- **THEN** the field keeps all of it as one draft with a line break, and nothing is sent

#### Scenario: Undo while it works

- **GIVEN** the latest answer has an Undo
- **WHEN** a turn is running and the person hovers or focuses Undo
- **THEN** it is disabled and its tooltip says "Wait for the answer"

### Requirement: The Stop button

While a turn runs the send button SHALL be a Stop button, shown whether or not the field holds text: the same plate as the send button with something to send (`surface-action-soft`, `surface-action-soft-hover` on hover and focus), the `SquareIcon` of 8 by 8 px with radius 1.5 in `icon-default`, and the tooltip and `aria-label` "Stop". On hover and keyboard focus the square SHALL shrink to 0.8 and return (it does not move under reduced motion).

#### Scenario: The Stop button

- **WHEN** a turn is running and the pointer is on the send button
- **THEN** it shows the 8 by 8 square in `icon-default` on `surface-action-soft-hover`, the square shrinks to 0.8 and returns, and the tooltip and `aria-label` say "Stop"

While a draft's first dashboard is being saved (the first request's store, before the request is sent) Stop SHALL carry `aria-disabled="true"` (not the `disabled` attribute, so it stays focusable), show the tooltip "Saving the dashboard" on hover and keyboard focus, have no hover change and no square gesture (as the empty send button), and a click or Enter on it SHALL do nothing. The `aria-label` stays "Stop". When the dashboard exists and the chat request is in flight Stop becomes active as above.

#### Scenario: Stop while the first dashboard is saved

- **WHEN** the person sends the first request of a draft and the dashboard is still being saved
- **THEN** Stop is `aria-disabled="true"` with the tooltip "Saving the dashboard", a click or Enter on it does nothing, and once the dashboard exists and the chat request is in flight Stop is active (no `aria-disabled`) and aborts the request

### Requirement: Stop ends the turn

Pressing Stop SHALL abort the request in flight (an `AbortController` on the `POST`; no endpoint is added, as closing the request already stops the model). The turn SHALL end as stopped, not as a failure: under the person's bubble the panel shows "Stopped. Nothing changed." in `body` and `text-muted` with no icon, and a Retry `IconButton` (`rotate-ccw`, tooltip and `aria-label` "Retry"). The panel then reloads the conversation once ("Stop after the version was stored").

#### Scenario: Stop

- **WHEN** a turn is running and the person presses Stop
- **THEN** the request is aborted, the working line goes, the person's bubble stays, and under it the panel shows "Stopped. Nothing changed." in `body` and `text-muted` and a Retry icon button with the tooltip "Retry"

#### Scenario: Retry after Stop

- **WHEN** the person presses Retry under "Stopped. Nothing changed."
- **THEN** the same request is sent again and the working line is shown

### Requirement: A request that did not reach a result comes back

A request that did not reach a result (after Stop, a failure, `version_changed`, or a first request whose dashboard was not created) SHALL go back into the field with the cursor at its end, unless the person typed there meanwhile: then nothing is overwritten. A request SHALL leave the field when sent, the first request on a new dashboard included. One that reached a result SHALL NOT come back.

#### Scenario: After Stop

- **WHEN** the person sends "revenue by plan", presses Stop and has typed nothing meanwhile
- **THEN** the field holds "revenue by plan" and the cursor is at its end

#### Scenario: Typed meanwhile

- **WHEN** the person sends "revenue by plan", types "and by month" while it runs, then presses Stop
- **THEN** the field keeps "and by month" and the stopped request does not replace it

#### Scenario: The first request fails to store

- **WHEN** the first request of a new dashboard fails before the dashboard is created
- **THEN** the request is back in the field and the Dashboards page lists no new dashboard

#### Scenario: The first request clears the field

- **WHEN** the person sends the first request on a new dashboard
- **THEN** the field is cleared at once, as for any other request

### Requirement: A failure looks like Stopped

A failed turn SHALL keep the person's bubble and show under it the `CircleAlertIcon` in `status-error` and the message in `body` and `text-default`; only the icon is red. The message SHALL say what to do. The messages are those of `messages.ts` (`modelFailure`, `CHAT_FAILED`, "That widget no longer exists."); no text is rewritten and no prompt text changes.

#### Scenario: An invalid answer

- **WHEN** the turn fails with an answer the model could not make valid
- **THEN** under the bubble the panel shows a red `circle-alert` and the text of `CHAT_FAILED` in `text-default`, and the request is back in the field

### Requirement: Retry only where trying again can help

A failed turn SHALL show the Retry `IconButton` (as in "Stop ends the turn") for an invalid answer, `provider_unreachable`, `provider_timeout`, a provider limit (429), a provider outage (5xx), `provider_bad_response`, a network failure (the request did not reach the server or the connection dropped), a server error (5xx, except `source_error`) and `source_unreachable`. It SHALL NOT show it for `answer_cut_off`, `widget_not_found`, `remote_not_allowed`, a refused key (401, 403), `model_not_found`, `invalid_config`, any other provider status, `source_error` and the other source errors (a hidden column, a rejected query, a query that is too expensive): their message says what to change or who can.

#### Scenario: Provider errors that can be retried

- **WHEN** a turn fails with `provider_unreachable`, and another with `provider_timeout`
- **THEN** each shows its text with the red icon and a Retry icon button

#### Scenario: A network failure or a server error

- **WHEN** a turn fails because the connection dropped, and another because the server answered 500
- **THEN** each shows its message with the red icon and a Retry icon button, and the request is back in the field

#### Scenario: Source errors

- **WHEN** a turn fails with `source_unreachable`, another with `source_error`, and another with a hidden column, a rejected query or a query that is too expensive
- **THEN** the first shows a Retry icon button; the others (the `source_error` sentence of “Source read failure texts” among them) show their message with the red icon and no Retry

#### Scenario: Answer cut off

- **WHEN** the turn fails with `answer_cut_off`
- **THEN** "The answer was too long for the model and was cut off. Ask for less, or one thing at a time." shows with the red icon and no Retry, and the request is back in the field

#### Scenario: A widget that is gone

- **WHEN** the server answers `widget_not_found`
- **THEN** "That widget no longer exists." shows with the red icon and no Retry

#### Scenario: A provider limit or outage

- **WHEN** a failed answer has `provider_http_error` with `error.status` 429, another 500 and another 529
- **THEN** each shows its text of "Model failure texts by cause" with the red icon and a Retry icon button

#### Scenario: Setup and account causes

- **WHEN** a failed answer has `provider_http_error` with `error.status` 401, another 403, another 402, and others have `model_not_found` and `invalid_config`
- **THEN** each shows its text of "Model failure texts by cause" with the red icon and no Retry, and the request is back in the field

### Requirement: The Settings link for a remote model

For `remote_not_allowed` an admin SHALL see "Settings" in the message as a link to Settings; a person who is not an admin sees the text with no link ("Ask an admin to allow remote models").

#### Scenario: A remote model that is not allowed

- **WHEN** the turn fails with `remote_not_allowed`
- **THEN** no Retry is shown; an admin sees "Settings" in the text as a link to Settings, and an editor sees the same text with no link

### Requirement: Stop after the version was stored

When the server had stored the version before the abort arrived, the panel's one reload of the conversation after Stop SHALL show the stored change as an ordinary answer (its text, rows and actions line) in place of "Stopped. Nothing changed.", and the request SHALL NOT come back into the field.

#### Scenario: Reload after Stop

- **GIVEN** the server stored the version just before the abort arrived
- **WHEN** the panel reloads the conversation after Stop
- **THEN** the answer shows as for any answer with changes, and the field is not refilled

### Requirement: The working dots

The working indicator SHALL be three dots of 4 px in `accent-fill`, 2 px apart, that fade in turn while the AI works (the way a messenger shows typing). Under reduced motion the three dots SHALL stay still. The same indicator is used by the working line and by the collapsed panel's button (`ask-ai-panel-scope`); one dot always means unread (`ask-ai-panel-scope`, "Collapse").

#### Scenario: The dots move

- **WHEN** the working line is shown
- **THEN** it has three 4 px `accent-fill` dots 2 px apart whose fade runs in turn, and no 8 px pulsing dot

#### Scenario: Reduced motion

- **GIVEN** the person prefers reduced motion
- **WHEN** the working line is shown
- **THEN** the three dots are drawn and do not animate

### Requirement: Retry and Send again send the request of the bubble

Retry (after Stop or a failure) and "Send again" (after `version_changed`) SHALL send the original request, the text of the person's bubble above them, and SHALL NOT take the text of the field. The field keeps what it holds: when it still holds exactly the request that came back, it is cleared as for any send; otherwise it is left as it is. What the person edited in the field goes with the send arrow only.

#### Scenario: Retry with an edited field

- **GIVEN** a turn "revenue by plan" was stopped, and the person changed the field to "revenue by month"
- **WHEN** the person presses Retry
- **THEN** "revenue by plan" is sent, and the field still holds "revenue by month"

#### Scenario: Send again with an edited field

- **GIVEN** `version_changed` brought the request back, and the person edited the field
- **WHEN** the person presses "Send again"
- **THEN** the request of the bubble is sent on the new version, and the edited field text stays in the field

### Requirement: A change row

Each change of an answer, and each widget of a removal proposal, SHALL be one row of `ChatChangeRow`, with no border: the type icon of 16 px in `icon-muted`, the title in `body`, then the action word in `label` and `text-muted`. The action word is "added", "changed" (for `replaced`) or "removed", in lower case; a row of a proposal that is not applied has none. The title is by "A row title names the widget".

#### Scenario: Action words

- **WHEN** an answer added "Revenue", replaced "Sales by category" and a later turn removed "Orders"
- **THEN** the rows end with "added", "changed" and "removed" in `label` and `text-muted`

### Requirement: Change row height

A change row SHALL be 24 px high with 2 px of padding above and below, and stacked rows SHALL have no gap between them. Where the design system has no 2 px token the row has `min-height: 24px` and no vertical padding.

#### Scenario: Row height

- **WHEN** the panel shows three change rows one under another
- **THEN** each is 24 px high with 2 px above and below its content, and there is no gap between them

### Requirement: Change row icons

The icon of a row SHALL be by its `type`: `KpiCard` `HashIcon` (`hash`), `LineChart` `ChartLineIcon` (`chart-line`), `BarChart` `ChartBarIcon` (`chart-bar`), `DataTable` `Table2Icon` (`table-2`), `Filter` `FunnelIcon` (`funnel`), a row of several widgets `LayoutGridIcon` (`layout-grid`), whose title is "N widgets". A row with no type keeps an empty 16 px slot.

#### Scenario: The icons

- **WHEN** the panel shows rows for a `KpiCard`, `LineChart`, `BarChart`, `DataTable` and `Filter`
- **THEN** their icons are 16 px `icon-muted`: `hash`, `chart-line`, `chart-bar`, `table-2` and `funnel`

#### Scenario: A row of several widgets

- **WHEN** a row stands for several widgets
- **THEN** its icon is `layout-grid`

### Requirement: A low-confidence row names its assumption

When the widget is low-confidence (its state is `low_confidence`) the row SHALL show a second line under the title: the assumption itself, in `caption` and `text-muted`, up to two lines, with the same text as the widget's Hint on the canvas. It SHALL have no warning icon and no warning colour.

#### Scenario: Low confidence

- **GIVEN** a widget in the state `low_confidence` with the assumption "Revenue is counted by order date."
- **WHEN** the panel shows its row
- **THEN** a second line under the title shows that text in `caption` and `text-muted`, two lines at most, with no icon and no warning colour

### Requirement: Row hover and focus

On hover and on keyboard focus a row SHALL have the fill `surface-hover` and the radius `control`, and extend 6 px beyond the text on each side (a negative inline margin, so the text does not move); focus also shows the focus ring. The class SHALL stay `.pl-summary__row`, whose hover and focus rules stay on `surface-hover` (`theme-tokens`).

#### Scenario: Hover widens the row

- **WHEN** the pointer is on a row
- **THEN** the row has the fill `surface-hover` and the radius `control`, is 6 px wider than the text on each side, and the text has not moved

### Requirement: A row peeks its widget

While the pointer is on a change row, or keyboard focus is in it, its widget SHALL be in `peek` on the canvas, in any state of the widget (`low_confidence` included), and leave `peek` when the pointer or focus leaves. A row of a `Filter` SHALL peek its `FilterTrigger`: a 2 px border in its own `border-control`, not `border-strong`.

#### Scenario: A filter peeks its trigger

- **WHEN** the person hovers the row of a `Filter` "Channel"
- **THEN** its `FilterTrigger` on the filter bar shows a 2 px border in `border-control`

#### Scenario: Peek in a low-confidence widget

- **WHEN** the person hovers the row of a widget in the state `low_confidence`
- **THEN** that widget shows the peek border

### Requirement: A click on a row scrolls to its widget

A click or Enter on a change row SHALL scroll the canvas so that the widget is in view (`block: "nearest"`; no smooth scroll under reduced motion) and hold its `peek` for about 1 s. It SHALL NOT select the widget: no selected state, no scope chip, no inspector.

#### Scenario: Click scrolls and holds

- **GIVEN** the widget "Sales by category" is below the visible canvas
- **WHEN** the person clicks its row, or presses Enter on it
- **THEN** the canvas scrolls to the widget, it shows the peek for about 1 s, and it is not selected, there is no scope chip and the inspector does not open

### Requirement: A row whose widget is gone is inert

A change row or removal row whose widget is no longer on the dashboard the panel shows SHALL keep its icon and text and SHALL NOT react: no hover fill, no focus stop, no click, no peek.

#### Scenario: After Undo

- **WHEN** a turn is undone and its added widget leaves the dashboard
- **THEN** the row keeps its icon and text, has no hover fill, cannot be focused and does nothing on click

### Requirement: Undone takes the place of Undo

After Undo the actions line SHALL read "Version N · Undone" in `label` and `text-muted`: "Undone" takes the place of the Undo button, and it is text, not a control.

#### Scenario: An older change

- **WHEN** the panel shows an answer of version 5 while the dashboard is at version 7
- **THEN** its actions line shows "Version 5" and no Undo

### Requirement: The actions line

Under the rows of an answer with changes (and the repair line, when shown) the panel SHALL show one actions line: "Version N" in `label` and `text-muted` (N is the version the turn stored), which opens the dashboard's Version history (Version history of the dashboard, opened with no version preselected). An applied removal SHALL have the same line.

#### Scenario: Version opens History

- **WHEN** the person presses "Version 7"
- **THEN** the Version history of the dashboard opens

#### Scenario: After Undo

- **GIVEN** the latest answer of version 7 had Undo
- **WHEN** the person presses Undo
- **THEN** the actions line of that answer reads "Version 7 · Undone" in `label` and `text-muted` with no Undo button, and its rows whose widgets are back on the dashboard react again

### Requirement: Undo is an icon button on the latest change

On the actions line, only for the latest change of the dashboard (the message whose version is the dashboard's current version) and only for a person who can edit, the panel SHALL show Undo: an `IconButton` of the `ghost` variant with the `undo-2` icon, the tooltip "Undo" and the accessible name "Undo". It SHALL NOT be a text Button. While the AI works it is disabled ("The field while the AI works").

#### Scenario: The latest change

- **WHEN** the panel shows the latest answer with changes of version 7, as an editor
- **THEN** its actions line shows "Version 7" and a ghost icon button `undo-2` with the tooltip "Undo"

### Requirement: Clarify

The options of a clarifying question SHALL stay `Button` of size `s`, secondary, and wrap onto more lines when they do not fit, unless the question has `coverage`: then every option is a `ChatOption` ("Answers that cover different rows"). Options are shown under the latest answer only, while no turn runs. While such a question is open, the placeholder of the field SHALL be "Or type your answer".

#### Scenario: Options wrap

- **WHEN** a question has three long options and no `coverage` in a 340 px panel
- **THEN** they are secondary `s` buttons that wrap onto further lines

#### Scenario: The placeholder under an open question

- **WHEN** the latest message is a question with options
- **THEN** the field's placeholder is "Or type your answer", and after the person answers the usual placeholder returns

### Requirement: A removal proposal

The rows of a removal proposal SHALL be change rows with no action word. Only under the latest answer, for a person who can edit, the panel SHALL show one `Button` of size `s`, secondary (no red), "Remove N widgets" ("Remove 1 widget" for one), in a row aligned to the right of the panel (the main action last, as in the app's dialogs); the options of "Clarify" stay on the left. An older proposal SHALL keep its rows with no button and no mark. There SHALL be no Dismiss. A removal proposal SHALL have no sentence that repeats the request ("You asked to remove the …") and no other text of the answer: only its rows and the button, whether a widget was selected or not. The answer's stored `text` is kept for the history and is not shown.

#### Scenario: The latest proposal

- **WHEN** the latest answer proposes removing two widgets
- **THEN** its rows have no action word and under them a secondary `s` button "Remove 2 widgets" is shown at the right edge of the panel, and there is no Dismiss

#### Scenario: An older proposal

- **WHEN** the person sends another message after a proposal
- **THEN** the proposal keeps its rows, with no button and no mark

#### Scenario: No repeated request

- **WHEN** a removal proposal is shown, from a message with a widget selected and from one with none
- **THEN** the panel shows only the rows and the button, and no sentence that repeats the request

### Requirement: After a removal is applied

After the person applies a removal proposal, its rows SHALL get the action word "removed" and, their widgets being gone, become inert; then the actions line SHALL show "Version N" and Undo as for any change, N being the version the removal stored. The server keeps N with the proposal message (`dashboards-api`, "A removal records the version that applied it"), so the line is the same after a reload.

#### Scenario: After Apply

- **WHEN** the person presses "Remove 2 widgets" and the dashboard is saved as version 8
- **THEN** both rows get "removed" and go inert, the button is gone, and the actions line shows "Version 8" and Undo

#### Scenario: After a reload

- **GIVEN** a removal applied as version 8
- **WHEN** the page is reloaded
- **THEN** the same rows, "removed", "Version 8" and Undo (while it is the latest change) show

### Requirement: Notes on how the answer was made

An answer SHALL show the existing lines about how it was made after its change rows and the repair line and before the actions line, each on its own line in `caption` and `text-subtle`, with no icon, in this order: "Looked at N of M tables" (when the table selection ran), then "Put back pinned fields" (the existing line that says pinned fields were put back, when any were; its wording is the panel's today). Their texts do not change and are not part of the answer text.

#### Scenario: The order

- **GIVEN** an answer with changes that was repaired, looked at 4 of 9 tables and had a pinned field put back
- **WHEN** the panel shows it
- **THEN** below the rows it shows, in this order, "Fixed an invalid answer before saving.", "Looked at 4 of 9 tables" and the pinned-fields line, each in `caption` and `text-subtle`, and then the actions line

### Requirement: A removal applied before the version was kept

A proposal whose widgets are gone and that has no stored version (applied before this change, or removed by other means) SHALL show "removed" on its rows and no "Version N" line.

#### Scenario: Applied before this change

- **GIVEN** a proposal with no stored version whose widgets are gone
- **WHEN** the panel shows it
- **THEN** its rows say "removed" and there is no "Version N" line

### Requirement: A person's message carries its widget

A message of a person that has `widgetId` SHALL be returned by `GET /api/v1/dashboards/{id}/chat` and by `POST` (`user`) with `widget`: `{ title, type }`, the title by "A row title names the widget" and `type` a catalog component name. `widget` is derived on every read, is not stored with the message and is not in the model's history. A message with no `widgetId` has none. No prompt text changes.

#### Scenario: The widget is there

- **GIVEN** a message sent with `widgetId` of the `BarChart` "Sales by category", still on the dashboard
- **WHEN** `GET` returns it
- **THEN** it has `widget` `{ title: "Sales by category", type: "BarChart" }`

### Requirement: Where the widget is read from

The widget SHALL be read from the dashboard's current version when it is there; when it is gone, from the version the message was sent on (the route stores that base version with the message; for a message stored before, the newest version created at or before its time). When that version is no longer kept, or the widget is not in it, the message has no `widget`.

#### Scenario: The widget is gone

- **GIVEN** the same message after the widget was removed in a later version
- **WHEN** `GET` returns it
- **THEN** it has `widget` read from the version it was sent on

#### Scenario: No version to read

- **GIVEN** the widget is gone and the version the message was sent on is no longer kept
- **WHEN** `GET` returns the message
- **THEN** it has no `widget`

### Requirement: A scoped message shows its widget

The person's bubble of a message that has `widget` SHALL show it above the text: the type glyph at 12 px and the title, in `caption` and `text-subtle`. A message with no `widget` shows no such line.

#### Scenario: A scoped message

- **WHEN** the panel shows a message sent with "Revenue by country" selected
- **THEN** the bubble has a line above its text with a 12 px `chart-bar` glyph and "Revenue by country" in `caption` and `text-subtle`

#### Scenario: No widget

- **WHEN** a message has `widgetId` but the response has no `widget`
- **THEN** the bubble shows its text only

### Requirement: Author and widget share one caption line

A bubble SHALL have at most one caption line above its text, in `caption` and `text-subtle`: the author, " · ", then the widget (glyph and title). Another person's message shows their name (`actor.label`); the person's own (`actor.you`) show no name. A message sent with an access token shows the token's name. The line holds only the parts that exist, and replaces the separate author line.

#### Scenario: Author and widget

- **WHEN** Olena's message was sent with "Revenue by country" selected
- **THEN** the caption line reads "Olena · " then a 12 px glyph and "Revenue by country"

#### Scenario: Own message

- **WHEN** the person's own message was sent with a widget selected
- **THEN** the caption line has the glyph and the title and no name and no separator

#### Scenario: An access token

- **WHEN** a message was sent with the access token "Grafana sync"
- **THEN** its caption line starts with "Grafana sync"

#### Scenario: Nothing to say

- **WHEN** the person's own message has no widget
- **THEN** the bubble has no caption line

### Requirement: View only

For a person who can read the conversation but not send to it, the line "You can view this conversation but can’t send messages." SHALL stay in the place of the field ("Message box"). Change rows (where an answer has them) SHALL still scroll and peek, and "Version N" SHALL still open the Version history. There SHALL be no Undo, no "Remove N widgets", no options, no Retry or "Send again", and no scope chip.

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard whose latest answer has changes, a removal proposal and a question with options
- **THEN** the line replaces the field, the rows hover, peek and scroll, "Version N" opens the history, and no Undo, removal button, option button or Retry is shown

### Requirement: The conversation sits at the composer

The message list of the Ask AI panel SHALL be anchored to the bottom, next to the message box, as in messengers (`justify-content: flex-end` or equivalent): with few messages the first one sits just above the working line of the turn ("The working line") and the message box, not at the top of the panel. A long history SHALL behave as before: the newest message at the bottom, the list scrolling up. This applies always, not only on the switch from the start screen.

#### Scenario: One message

- **GIVEN** a conversation of one message and its working line
- **THEN** the bottom of the working line is at the top of the message box (less the panel's padding), and the space is above the first message

#### Scenario: A long history

- **GIVEN** a conversation taller than the panel
- **THEN** the newest message is at the bottom, the list scrolls, and scrolling up shows the older messages

#### Scenario: Later requests

- **WHEN** a second request is sent on a stored dashboard
- **THEN** the list is still anchored to the bottom and the new message appears above the field

### Requirement: A removal asked for with a widget selected

With a widget selected (`widgetId` on the message), a message that is only a request to remove that widget SHALL be answered by the chat route without a model call, with a `propose_remove` outcome for that one widget: the stored answer has `widgets` with the selected widget (its title and `type`, as "A removal proposal carries its widget types"), as for any proposal. A message is such a request when, ignoring case and punctuation, its words are one of "delete", "remove", "hide", "drop", "get rid of" and nothing else but the words "please", "this", "it", "the", "selected", "widget" and the widget's own title. Any other message goes to the model as before, and the prompts do not change. The list is a closed list of English words, decided by the owner; a removal asked for in another language reaches the model and is refused by the sentence of "A refusal with a widget selected", whose last sentence points to the button. The rule never removes anything: the proposal needs the person's "Remove 1 widget" as every proposal does ("A removal proposal"). The turn SHALL write the usual `chat` audit entry (with no model and no prompt ids) and SHALL count against the rate limit as a message does.

#### Scenario: Words that mean remove

- **GIVEN** the widget "MRR by country" is selected
- **WHEN** the person writes "Delete", "remove it", "Hide this widget please" or "remove MRR by country"
- **THEN** each is answered with a removal proposal for "MRR by country", no model was called, and the answer holds the row and the button "Remove 1 widget"

#### Scenario: More than a removal

- **GIVEN** a widget is selected
- **WHEN** the person writes "remove the legend" or "hide the zero rows"
- **THEN** the message goes to the model as before ("hide the zero rows" is an ordinary change of the widget and is answered with changes), and no proposal is made

#### Scenario: Nothing is removed at once

- **WHEN** the person writes "delete" with a widget selected
- **THEN** the dashboard's version is unchanged until "Remove 1 widget" is pressed

#### Scenario: Without a selection

- **WHEN** the person writes "delete MRR by country" with no widget selected
- **THEN** the message goes to the model as before and may be answered with a proposal

### Requirement: A refusal with a widget selected

When a message with a widget selected (`widgetId`) is refused, the chat route SHALL replace the answer's text with this fixed sentence, in English, with the typographic quotes: "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit." The replacement SHALL apply to a refusal only. A refusal is recognised on what the model already returns, without a change of any prompt: the turn has a `widgetId`, the model's outcome is `message` (a scoped turn cannot propose a removal, `packages/model/src/chat.ts`), and the answer's text mentions the selection (the word "selected" or "selection": the scoped prompt tells the model to say that one widget is selected and the selection must be cleared first). The answer SHALL keep the outcome `message` and be stored and shown with the fixed sentence as its text. A `changes` answer (an ordinary change of the selected widget, such as "Hide the zero rows"), a `clarify` answer, and a `message` answer that does not mention the selection (the data cannot answer, a question about the widget) SHALL NOT be replaced. The sentence SHALL NOT be added to any answer of a turn with no widget selected, and no prompt text, prompt id or golden prompt file SHALL change.

#### Scenario: Another widget is refused

- **GIVEN** a widget is selected
- **WHEN** the person asks to change another widget and the model answers in words that one widget is selected
- **THEN** the stored and shown answer is the fixed sentence, whatever the model's words were

#### Scenario: An ordinary change is not a refusal

- **GIVEN** a widget is selected
- **WHEN** the person writes "Hide the zero rows" and the model answers with `changes`
- **THEN** the change is made as before and no fixed sentence is shown

#### Scenario: Other words stay

- **GIVEN** a widget is selected
- **WHEN** the model answers in words that do not mention the selection ("The data has no forecast")
- **THEN** that answer is shown as it is

#### Scenario: No selection

- **WHEN** a message is sent with no widget selected and the model answers in words
- **THEN** the fixed sentence is not used

### Requirement: Ideas under an answer about the data

When the latest answer is a text answer (`message`) to a question about what data there is, up to three ideas SHALL show under it as `ChatOptions` buttons (the secondary `s` buttons of "Clarify"), for example "MRR by plan". A click SHALL send the idea as a message, as an option of a question does. The ideas SHALL be the suggestions of the dashboard's source (`GET /api/v1/sources/{id}/suggestions`, "Suggestions come from numeric columns": built in code, no model call), in the order the API returns them, without those the dashboard already shows (a suggestion whose text equals, ignoring case and surrounding spaces, the title of a widget of the dashboard), at most three. With none left, a failed request or no `use` on the source, no buttons show and nothing else changes. They SHALL show only under the latest answer, only for a person who can edit, and only while no turn runs; once a message is sent they are gone and do not come back. The same ideas show again after a reload while the answer is still the latest. A question is about what data there is when its words, ignoring case and punctuation, hold one of "what data", "which data", "what tables", "which tables", "what columns", "which columns", "what fields", "which fields", "what is in the source", "what's in the source", "what does the source have", "what does this source have", "what data this source has", "what can I ask", "what can I build", "what can you show". The list is English only and closed; a question in another language or put another way gets no ideas. Ideas SHALL NOT show under any other answer. This is a rule in the frontend: the model's prompt and the answer's shape do not change, and nothing is stored.

#### Scenario: Ideas after a question about the data

- **GIVEN** the source suggests "Total mrr", "Mrr per month", "Churned accounts by plan" and "Latest metrics", and the dashboard shows "Total mrr"
- **WHEN** the person asks "what data this source has?" and the answer is a text answer
- **THEN** three buttons "Mrr per month", "Churned accounts by plan" and "Latest metrics" show under the answer

#### Scenario: A click sends the idea

- **WHEN** the person clicks "Mrr per month"
- **THEN** it is sent as a message, the buttons are gone, and the answer to it is shown

#### Scenario: Only the latest answer

- **WHEN** the person sends another message after the answer with ideas
- **THEN** the earlier answer shows no buttons

#### Scenario: Not for a viewer

- **WHEN** a person who cannot edit opens the conversation
- **THEN** no idea buttons show

#### Scenario: Another question

- **WHEN** the person asks "show revenue by month" and the answer is a text answer
- **THEN** no idea buttons show

#### Scenario: Nothing left

- **GIVEN** the dashboard already shows every suggestion, or the request for suggestions fails
- **WHEN** the person asks what data there is
- **THEN** the answer shows with no buttons and no error

### Requirement: The collapse button has no fill at rest

The "Collapse Ask AI" button in the header of the expanded panel (named "Close Ask AI" in the sheet under 1024 px) SHALL have no fill at rest, although it has `aria-expanded="true"` (the panel is expanded, so the value is right); its fill SHALL NOT follow `aria-expanded`. Its hover and pressed fills SHALL be those of any `IconButton`. The strip’s "Open Ask AI" button (`aria-expanded="false"`) is unchanged. This is the designer’s #921 (point 4).

#### Scenario: At rest

- **WHEN** the Ask AI panel is expanded and the pointer is elsewhere
- **THEN** the "Collapse Ask AI" button has `aria-expanded="true"` and a transparent background (no `accent-wash`)

#### Scenario: Hover

- **WHEN** the pointer is over the button
- **THEN** it shows the `IconButton` hover fill, and the fill goes when the pointer leaves

### Requirement: A request put in the field from a widget

When a widget's "Ask AI to fix" is pressed (`canvas`), the panel SHALL put the request in the message field and move focus to it with the caret at the end, and SHALL NOT send it, so the person can name the column before sending. When the panel is collapsed it SHALL open first (the sheet when the window is narrow). When the field already has text, that text SHALL stay as it is and the request SHALL NOT replace it. The widget becomes the scope (the chip) as after a click on its body, and any earlier scope is replaced.

#### Scenario: Empty field

- **WHEN** the button is pressed and the field is empty
- **THEN** the field holds the request, focus is in it, and no message is sent

#### Scenario: A field with text

- **GIVEN** the field holds "Show it as a bar chart"
- **WHEN** the button is pressed on a broken widget
- **THEN** the field still holds "Show it as a bar chart", the widget is the scope, and the panel is open with focus in the field

#### Scenario: Another scope

- **GIVEN** another widget is the scope
- **WHEN** the button is pressed on a broken widget
- **THEN** the chip names the broken widget

### Requirement: A source change in the chat

In the panel layout, under the latest answer of the conversation, after its options when it has them, the panel SHALL show one line: "Source: <name>" (`label`, `text-subtle`, the source's name cut in the middle when it does not fit, the whole name as its `title`) and, after it, the `Button` "Change source" (ghost, size `s`). The button SHALL open the source `SelectMenu` of "The source picker in Ask AI", with that menu's rows, order, search, admin actions and dialogs, placed as that requirement places it. The line and the button SHALL be shown only while all of these are true:

- the dashboard has never had a widget (`sourceLocked` is `false` in `GET /api/v1/dashboards/{id}`, "A dashboard's source can change until it has had a widget" of `dashboards-api`);
- the latest answer is a question (`clarify`) or a text (`message`); an answer with changes, a removal proposal and a failed or running turn show neither;
- the person can send messages ("View only" of this capability, and the layouts of `dashboard-start-screen`, "When the start screen shows");
- there is a source to choose besides the current one, or the person is an admin and can add one.

The line and the button SHALL be gone while a turn runs and come back when the latest answer settles.

Choosing another source SHALL keep the person in the chat, in the panel layout, and SHALL do all of these:

- call the server once (`POST /api/v1/dashboards/{id}/source`, "A source change keeps the conversation" of `dashboards-api`) with the dashboard's current version and the chosen source, and change nothing on the page until it answers; while it runs the button SHALL be disabled; on an error the old source stays and the options stay, and the error is shown under the line in `status-error` ("This dashboard has had a widget, so its source can no longer change." for `source_locked`);
- remove the options of the latest answer (they were written for the old source) and offer no ideas in their place, leave its text, and leave every earlier message as it is;
- put the last request of the person (the last message of the person, the one the latest answer replied to) back into the message box, and NOT send it, unless that request is an unedited idea or a picked option, or the box already holds text; in those cases the box stays as it was. A request is an unedited idea or a picked option when the panel sent it from an idea card with no change, or from an option button; the panel knows this from the page's memory at the time of sending, so after a reload a request counts as typed. The text goes into the box with the caret at its end and focus moves to the box. A scope chip, if one is set, is not touched;
- show the new source in the line, in the meta line under the title and in the ideas on the canvas ("Start from an idea" of `dashboard-start-screen`, which are the suggestions of the dashboard's source), with no page reload. After a question the canvas does not change: it still waits.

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

### Requirement: Undo of a turn keeps working with the restore rules

Undo of a turn (`POST /dashboards/:id/revert` with `{ toVersion: <the version before the turn> }`, see "Undo is an icon button on the latest change") SHALL behave as today under the rules of "Versions and revert" in `dashboards-api` that make a repeated restore add nothing and a restore of another version replace the restore row. The turn is the current version and is an AI version (reason `generate` or `edit`), never a `revert`, so its Undo adds a `revert` version restoring the version before it, with `restoredFrom` and the row text "Restored the version from …" in Version history, as today. A second request for the same version (Undo pressed twice, or a repeated request) SHALL add no version: its answer is `200` with the current dashboard, and the panel shows "Undone" once. After Undo, Version history SHALL show the version before the turn as "Restored" until the dashboard changes, as after a restore from the list. An Undo never replaces a restore row (when Undo is offered the current version is an AI version), and a restore from Version history after an Undo replaces the row the Undo wrote, because both are restore rows of an unchanged dashboard.

#### Scenario: Undo of the latest turn

- **GIVEN** the current version 7 was written by an AI turn
- **WHEN** the person presses Undo
- **THEN** `POST .../revert` has `{ toVersion: 6 }`, version 8 is added with the reason `revert`, the actions line reads "Version 7 · Undone", the dashboard shows version 6's document, and in Version history the row of version 6 reads "Restored"

#### Scenario: Undo requested twice

- **WHEN** the revert of Undo is sent twice for the same turn
- **THEN** one version is added and both answers are `200`

#### Scenario: Undo after a restore from History

- **GIVEN** the person restored version 3 from Version history (version 8), then the AI answered (version 9)
- **WHEN** the person presses Undo on version 9
- **THEN** version 10 is added restoring version 8, and versions 8 and 9 stay in the list

#### Scenario: Restore after Undo

- **GIVEN** Undo made version 8 (restored from 6) and nothing has changed
- **WHEN** the person restores version 3 from Version history
- **THEN** version 9 replaces version 8 and the list holds one restore row, "Restored the version from <date of version 3>, HH:mm"

### Requirement: The dashboard's name is set once by AI

In an unscoped chat turn whose answer is `changes` and carries a `title` that differs from the dashboard's stored title, `POST /api/v1/dashboards/{id}/chat` SHALL apply the new title in exactly these cases, and SHALL otherwise drop it, so that the stored version, the answer's `dashboard` and the stored title keep the old name (no error, no repair, the widgets as the model wrote them):

1. **The first widget of an unnamed dashboard.** The dashboard has no widget, its title is exactly "Untitled dashboard" (the placeholder a draft stores when the person typed no name; one shared constant), and the answer adds at least one widget.
2. **A rename the person asked for.** The person's message contains the new title and the answer's `text` contains it too, both compared without letter case and without quotation marks.

When the dropped title is all the answer would change (the answer's widgets are the same as the dashboard's, so it changes no widget), the route SHALL NOT keep the model's text, which would claim a rename that did not happen. It SHALL store and return the answer as `outcome` `message` with the text “To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.”, and write no version. When the answer also lists widgets, they are stored and the model's text stays.

A name that a person gave before the first widget (typed on the draft, or stored with the dashboard through the API) is never the placeholder, so AI does not replace it. A dashboard that already has a widget, a named empty dashboard, and a duplicate (which is stored with a name) are all the same: AI changes their name only in case 2. A turn with a widget selected still rejects a `title`. The pencil, Rename and `PUT /api/v1/dashboards/{id}` are not changed by this requirement: a person's own change of the name always applies.

#### Scenario: A named draft keeps its name

- **GIVEN** a draft named "Nina test" whose first request is "Revenue per month", and a model answer with `title` "Revenue overview" and one added widget
- **WHEN** the turn is stored
- **THEN** the dashboard's title is "Nina test" in the stored version, in the answer's `dashboard` and in the header, and the widget is added

#### Scenario: AI names an unnamed dashboard once

- **GIVEN** a dashboard titled "Untitled dashboard" with no widget, and an answer with `title` "Revenue overview" and one added widget
- **WHEN** the turn is stored
- **THEN** its title is "Revenue overview"
- **AND** a later answer with `title` "Monthly revenue" and a changed widget leaves the title "Revenue overview"

#### Scenario: Rename by asking in the chat

- **GIVEN** a dashboard "Revenue overview" with widgets, the message "Rename this to Sales" and an answer with `title` "Sales" and `text` "Renamed the dashboard to Sales."
- **WHEN** the turn is stored
- **THEN** the title is "Sales" and the answer says "Renamed the dashboard to Sales."

#### Scenario: A title the person did not ask for

- **GIVEN** a dashboard "Sales" with widgets, the message "Add a bar chart of orders by region" and an answer with `title` "Regional orders" and `text` "Added a bar chart of orders by region."
- **WHEN** the turn is stored
- **THEN** the title is still "Sales" and the bar chart is added

#### Scenario: A rename the message does not spell out

- **GIVEN** the message "Call it something shorter" and an answer with `title` "Sales" and `text` "Renamed the dashboard to Sales."
- **WHEN** the turn is stored
- **THEN** the title is unchanged, no version is written, and the answer is `outcome` `message` with the text “To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.”, not “Renamed the dashboard to Sales.”

#### Scenario: A dropped name with widgets

- **GIVEN** an answer with `title` "Sales", a changed widget and `text` "Changed the chart and renamed the dashboard to Sales."
- **WHEN** the message did not name "Sales" and the turn is stored
- **THEN** the widget is stored, the title is unchanged and the text is the model's

#### Scenario: A duplicate is not renamed

- **GIVEN** a duplicate named "Sales (copy)" with widgets, and an answer to "Add a KPI card" that carries `title` "Sales dashboard"
- **WHEN** the turn is stored
- **THEN** the title is still "Sales (copy)"

#### Scenario: A widget is selected

- **WHEN** a turn has a widget as its scope and the answer carries a `title`
- **THEN** the answer is rejected as before ("One widget is selected: do not change the title.")

### Requirement: The chat's Undo sends undoTurn

The Undo of a turn (the icon button on the latest change, `chat-panel` "Undo is an icon button on the latest change") SHALL send `POST /api/v1/dashboards/{id}/revert` with `{ toVersion, undoTurn: true }`. The Restore of Version history and "Undo last change" of a widget SHALL NOT send it. After the answer the page SHALL show the title of the returned dashboard.

#### Scenario: Undo after a chat rename

- **GIVEN** a dashboard "Revenue overview" and a chat turn "Rename this to Sales" that stored version 4 with the title "Sales"
- **WHEN** the person presses Undo on that turn
- **THEN** the request is `{ toVersion: 3, undoTurn: true }` and the header shows "Revenue overview"

#### Scenario: Undo of the first widget keeps AI's name

- **GIVEN** a draft with no name whose first turn added a widget and named the dashboard "Revenue overview"
- **WHEN** the person presses Undo on that turn
- **THEN** the widget is gone and the header still shows "Revenue overview"

### Requirement: The finding cards and their buttons

The panel SHALL draw a message of outcome `propose_merge` with `FindingCard` and one actions row per card or set, as in "The layout of a finding's actions". Every open finding (`value-merge-chat`, "A finding stays open until its groups are decided") SHALL show its buttons, wherever it is, while no turn runs and only for a person who can edit. A finding that is not open keeps its cards and result lines and has no buttons.

#### Scenario: Button order

- **WHEN** a finding of one group is open
- **THEN** the row shows `Keep separate` and `Edit name` as ghost buttons on the left and `Merge` as a secondary button at the right end

#### Scenario: An older finding

- **WHEN** the person sends another message
- **THEN** the finding keeps its card and its buttons, until a newer finding of the same groups is shown

#### Scenario: A viewer

- **WHEN** a viewer opens the conversation
- **THEN** the cards show and no button does

### Requirement: Space above the composer

The Ask AI panel SHALL keep 16 px (`space-4`) between the last card or button row of the conversation and the divider above the message box, fixed in the `ChatPanel` component (the conversation list's bottom padding), so that a finding card or a row of buttons never touches the divider; it SHALL NOT add space when the list is empty, and SHALL NOT change the anchoring of "The conversation sits at the composer".

#### Scenario: A row of buttons last

- **WHEN** the last element of the conversation is a row of buttons
- **THEN** its bottom edge is 16 px above the composer divider

#### Scenario: The empty panel

- **WHEN** the panel has no message
- **THEN** the empty panel is unchanged

### Requirement: The Source line and reduced motion

Under `prefers-reduced-motion: reduce` the row of "Change source" SHALL have its final box (height and margin) in the first frame it is laid out, with the answer above it, and SHALL only fade in, `opacity` 0 to 1 over `motion-duration-fast`. It SHALL NOT animate height, margin, `transform` or clipping. Nothing SHALL move while a turn works, when the answer replaces it, or for 1 s after. Normal motion is unchanged.

#### Scenario: Nothing moves under reduced motion

- **GIVEN** `prefers-reduced-motion: reduce` and an editor on a dashboard that never had a widget
- **WHEN** a request is sent that is answered with a question or a text, and the answer settles
- **THEN** from the first frame that shows the working dots to 1 s after the answer replaces them, no element moves more than 2 px between two frames, including the frame where the answer replaces the working line, the log's `scrollTop` does not change except to stay at its end, the line's box height is the same from the first frame it exists, and its `opacity` goes from 0 to 1 over `motion-duration-fast`

#### Scenario: Normal motion keeps the growing line

- **GIVEN** no reduced-motion preference
- **WHEN** the latest answer settles and the Source line appears
- **THEN** the line grows from height 0 over `motion-duration-reveal`, as before

### Requirement: Model failure texts by cause (1 of 2)

A failed answer SHALL show the text of its cause, each ending "Nothing was changed.". `provider_http_error` SHALL be told by `error.status` of the answer (`generation-api`; no new field): 401 or 403; 429; 500 to 599 (529 too); any other status. `provider_bad_response` SHALL use the 500 to 599 text. The texts SHALL be those of the scenarios, character for character.

#### Scenario: A refused key

- **WHEN** a failed answer has `provider_http_error` with `error.status` 401, and another 403
- **THEN** each shows "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed." and no text with "say it another way"

#### Scenario: A provider limit

- **WHEN** a failed answer has `provider_http_error` with `error.status` 429
- **THEN** it shows "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed."

#### Scenario: A provider outage

- **WHEN** a failed answer has `provider_http_error` with `error.status` 500, another 529, and another has `provider_bad_response`
- **THEN** each shows "The model provider is having trouble. Try again in a few minutes. Nothing was changed."

### Requirement: Model failure texts by cause (2 of 2)

`model_not_found`, `invalid_config` and a `provider_http_error` of any other status SHALL show the texts of the scenarios, the last with the status number in place of `<status>`. `CHAT_FAILED` SHALL stay only for an answer that came back and was not valid, and for a code without a text of its own. No text SHALL name an environment variable, and no prompt text SHALL change.

#### Scenario: A model that is not available

- **WHEN** a failed answer has `model_not_found`
- **THEN** it shows "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed."

#### Scenario: A model that is not set up

- **WHEN** a failed answer has `invalid_config`
- **THEN** it shows "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed."

#### Scenario: Another provider status

- **WHEN** a failed answer has `provider_http_error` with `error.status` 402
- **THEN** it shows "The model provider refused the request (HTTP 402). An admin can check the provider account and key. Nothing was changed."

#### Scenario: An invalid answer keeps its text

- **WHEN** a turn fails with an answer that came back and was not valid
- **THEN** it shows the text of `CHAT_FAILED` ("The model could not give a valid answer. Nothing was changed. Try again, or say it another way.") with a Retry icon button

### Requirement: The working row reserves the Source line

Under `prefers-reduced-motion: reduce`, while a turn works and its answer will carry a Source line (the condition that shows it), the working row SHALL hold an empty box with `aria-hidden="true"`, as high as the Source line with its margin (34 px). The answer SHALL replace it with no change in height. The box sits between the working line and the message box, so under reduced motion the working line stands 42 px higher while it waits. Normal motion SHALL NOT have the box.

#### Scenario: The box is there while waiting

- **GIVEN** `prefers-reduced-motion: reduce` and a turn that is working, with a source to choose on a dashboard that never had a widget
- **THEN** the working row has an empty box hidden from assistive technology, as high as the Source line, and the request bubble does not move when the answer replaces the row

#### Scenario: No Source line, no box

- **GIVEN** `prefers-reduced-motion: reduce` and a working turn whose answer will not carry a Source line, or no reduced-motion preference
- **THEN** the working row has no such box

### Requirement: The ideas menu opens on "/" (1 of 4)

In the message field of the Ask AI panel and of the start screen, a "/" typed at the start of the text, or right after a whitespace character (a space or a line break), SHALL open the ideas menu above the field.

A "/" inside a word SHALL NOT open it ("revenue/cost", "http://x", "and/or").

The menu belongs to the token that begins at that "/" and ends at the caret or at the first whitespace after the "/": the text between them is the query.

#### Scenario: A slash at the start

- **GIVEN** an empty field
- **WHEN** the person types "/"
- **THEN** the ideas menu opens above the field, its query is empty, and the field holds "/"

#### Scenario: A slash after a space

- **GIVEN** the field holds "Show "
- **WHEN** the person types "/"
- **THEN** the ideas menu opens

### Requirement: The ideas menu opens on "/" (2 of 4)

A query SHALL hold no whitespace: typing a space after the query, or moving the caret out of the token, closes the menu, and a caret back inside a token that starts with "/" opens it again.

Deleting the "/" closes it.

The menu SHALL also open from the Ideas button ("The Ideas button").

A "/" that arrives by paste SHALL NOT open the menu; a "/" that arrives by typing or by the Ideas button SHALL.

#### Scenario: A slash after a line break

- **GIVEN** the field holds "Show orders" and a line break
- **WHEN** the person types "/"
- **THEN** the ideas menu opens

#### Scenario: A slash inside a word

- **GIVEN** the field holds "revenue"
- **WHEN** the person types "/" and then "cost"
- **THEN** the menu never opens and the field holds "revenue/cost"

### Requirement: The ideas menu opens on "/" (3 of 4)

After Escape or Tab has closed the menu ("Choosing from the ideas menu"), the menu SHALL stay closed for that token, whatever is typed in it, and open again only for a new "/" that meets the rule above, or from the Ideas button.

The menu SHALL close when the field loses focus (a click outside, or Tab) and SHALL NOT take focus: focus stays in the field the whole time.

#### Scenario: A pasted slash

- **WHEN** the person pastes "/rev" into an empty field
- **THEN** the menu does not open

#### Scenario: A space ends the query

- **GIVEN** the menu is open with the query "rev"
- **WHEN** the person types a space
- **THEN** the menu closes, the field holds "/rev " and Enter sends it as typed

### Requirement: The ideas menu opens on "/" (4 of 4)

The menu SHALL work in every state in which the field accepts text: the start screen, the panel with or without a scoped widget, under an open question, and while a turn runs.

A person who cannot send sees no field, and so no menu.

#### Scenario: Back into the token

- **GIVEN** the field holds "/rev" and the menu is closed because the caret is elsewhere
- **WHEN** the caret moves to the end of "/rev" with the arrow keys
- **THEN** the menu opens with the query "rev"

#### Scenario: Escape keeps it closed

- **GIVEN** the menu is open with the query "re"
- **WHEN** the person presses Escape and types "v"
- **THEN** the menu stays closed and the field holds "/rev"

#### Scenario: Under a scoped widget

- **GIVEN** a widget is the scope of the message
- **WHEN** the person types "/" in the field
- **THEN** the menu opens with the same rows, and the scope chip is unchanged

### Requirement: The rows of the ideas menu (1 of 6)

The menu SHALL be the surface of the `SelectMenu` popup without the search row, built from `ComboboxMenu`, `MenuSection` and `MenuMessage` ("The ideas menu popup" of `form-components`); the field is the search.

A row SHALL be a ready request of the source, written as the start-screen idea cards write it ("Revenue per month", "Total amount", "Latest orders"), never a column name, with the 16 px icon of its type before the text:

#### Scenario: Sections with no text

- **GIVEN** a source with the ideas "Total amount" (`KpiCard`), "Amount per month" (`LineChart`), "Amount by status" (`BarChart`) and "Latest orders" (`DataTable`)
- **WHEN** the person types "/" in an empty field
- **THEN** the menu shows the sections "Numbers", "Trends", "Breakdowns" and "Tables", each with its row and the icon `hash`, `chart-line`, `chart-bar` and `table-2`, and "Total amount" is active

### Requirement: The rows of the ideas menu (2 of 6)

`hash` for `KpiCard`, `chart-line` for `LineChart`, `chart-bar` for `BarChart` and `table-2` for `DataTable`.

The text is on one line, cut with an ellipsis, and the whole text is the row's `title`.

With an empty query the menu SHALL show sections by widget type, in this order, each as a `MenuSection` named by its label:

"Numbers" (`KpiCard`), "Trends" (`LineChart`), "Breakdowns" (`BarChart`) and "Tables" (`DataTable`).

A section with no row SHALL NOT be shown.

#### Scenario: A section with no row is not shown

- **GIVEN** a source with no time column, so no `LineChart` idea
- **WHEN** the menu opens with an empty query
- **THEN** there is no "Trends" label

### Requirement: The rows of the ideas menu (3 of 6)

The first row of the first section SHALL be active (highlighted) when the menu opens.

With a query, the menu SHALL show one flat list of the matching rows, with no section label, in the same order (the order of the sections, then the order the generator returns), and the first row SHALL be active.

#### Scenario: Matches are one flat list

- **GIVEN** the rows "Total amount", "Amount per month" and "Amount by status"
- **WHEN** the person types "/am"
- **THEN** the menu shows "Total amount", "Amount per month" and "Amount by status" in that order, in one list with no section label, and "Total amount" is active

### Requirement: The rows of the ideas menu (4 of 6)

A row SHALL match when the query, compared case-insensitively and without accents, is the start of a word of the request: "rev" matches "Revenue per month" and "Total revenue", "month" and "per" match "Revenue per month", and "evenue" matches nothing. A word is a run of letters or digits. A row's section label SHALL NOT be matched. There is no limit of rows per type and no limit in total; the list scrolls ("The ideas menu popup").

#### Scenario: A word start only

- **WHEN** the person types "/mount"
- **THEN** no row matches (the word "Amount" does not start with "mount") and the menu shows "No ideas match “mount”. Enter sends it as typed."

### Requirement: The rows of the ideas menu (5 of 6)

With a query and no match, the menu SHALL show only the `MenuMessage` `empty` "No ideas match “xyz”. Enter sends it as typed." (the query between typographic quotes U+201C and U+201D, and the message announced politely), no `listbox` and no active row; Enter then sends the text as typed. The menu SHALL be the same while ideas load or fail ("Ideas come from the source").

#### Scenario: No match

- **WHEN** the person types "/xyz"
- **THEN** the menu shows only the message "No ideas match “xyz”. Enter sends it as typed.", it has no `role="listbox"` and no option, and ArrowDown changes nothing

### Requirement: The rows of the ideas menu (6 of 6)

The active row SHALL stay in view when it changes. The pointer SHALL make the row under it active and SHALL NOT move focus (a `mousedown` on the menu is prevented).

#### Scenario: No limit

- **GIVEN** a source of three tables with 14 `BarChart` ideas
- **WHEN** the menu opens
- **THEN** the "Breakdowns" section holds all 14 rows and the menu scrolls

#### Scenario: A safety cap

- **GIVEN** a source whose tables would give more than 500 ideas
- **WHEN** the menu opens
- **THEN** the list holds the first 500 ideas in the usual order and no more

#### Scenario: The scrolling list is not a tab stop of its own

- **WHEN** the menu shows rows
- **THEN** no row has a `tabindex`, the scrolling list carries `tabindex="0"` only because the accessibility check requires a scrollable region to be focusable, and Tab closes the menu before focus moves, so focus goes to the next control after the field

### Requirement: Choosing from the ideas menu (1 of 5)

The keys of the menu SHALL work with focus staying in the field:

- ArrowDown and ArrowUp move the active row, skipping section labels and messages, and wrap at the ends. They do not move the caret while the menu shows rows. With no row (the message only), they do nothing.

#### Scenario: Pick with Enter

- **GIVEN** the menu is open with the query "rev" and "Revenue per month" is active
- **WHEN** the person presses Enter
- **THEN** the field holds "Revenue per month", the caret is at its end, the menu is closed, focus is in the field and nothing is sent

### Requirement: Choosing from the ideas menu (2 of 5)

- Enter, while the menu shows rows, SHALL pick the active row. Enter, with the menu closed or showing only a message, SHALL do what it does today ("Message box": send, or nothing while a turn runs or the message is empty). Shift+Enter, and Enter that confirms an IME composition, SHALL NOT pick.

- A click on a row SHALL pick it.

- Escape SHALL close the menu and keep the text; the Escape SHALL NOT reach the panel (it does not collapse the panel or close the sheet) while the menu was open.

#### Scenario: Pick with a click

- **WHEN** the person clicks the row "Latest orders"
- **THEN** the field holds "Latest orders", focus is still in the field, and nothing is sent

#### Scenario: Text before and after stays

- **GIVEN** the field holds "Add /rev and sort it" with the caret after "/rev"
- **WHEN** the person picks "Revenue per month"
- **THEN** the field holds "Add Revenue per month and sort it" and the caret is right after "month"

### Requirement: Choosing from the ideas menu (3 of 5)

- Tab SHALL close the menu, keep the text, and move focus on as Tab does everywhere (it is not prevented).

- Home, End, PageUp and PageDown move the caret in the text as usual.

#### Scenario: Arrows

- **GIVEN** the menu shows three rows with the first active
- **WHEN** the person presses ArrowDown twice, then ArrowDown again
- **THEN** the third row is active, then the first (wrapped), and the caret has not moved

### Requirement: Choosing from the ideas menu (4 of 5)

A pick SHALL replace the token ("/" and its query) with the text of the row, SHALL leave the text before and after the token as it was, SHALL put the caret right after the inserted text, keep focus in the field, close the menu and SHALL NOT send. The menu SHALL NOT open again for the inserted text. When the result would be longer than the field's limit (2000 characters on the start screen), the inserted text SHALL be cut to fit.

#### Scenario: Escape

- **GIVEN** the menu is open with the query "re" in the panel
- **WHEN** the person presses Escape
- **THEN** the menu closes, the field still holds "/re", focus is in the field, and the panel is still open

#### Scenario: Escape with the menu closed

- **GIVEN** the menu is closed and the Ask AI sheet is open on a narrow window
- **WHEN** the person presses Escape in the field
- **THEN** the sheet reacts as it does without this change

### Requirement: Choosing from the ideas menu (5 of 5)

A field that holds exactly the text of a picked row after the pick SHALL count as an idea the person has not edited for the rules of "The source trigger in the field" (`dashboard-start-screen`) and "A source change in the chat" ("an unedited idea or a picked option"), as if it came from an idea card; any later typing, deleting or pasting makes it the person's own text. A pick into a field that held other text does not.

#### Scenario: Tab

- **GIVEN** the menu is open
- **WHEN** the person presses Tab
- **THEN** the menu closes, the text stays, and focus moves to the next control (the Ideas button or the send button)

#### Scenario: An unedited pick and a source change

- **GIVEN** an empty field on a draft, and the person picks "Revenue per month" from the menu
- **WHEN** the person chooses another source in the trigger
- **THEN** the field is cleared, as for an unedited idea card

### Requirement: Send follows Enter with the ideas menu (1 of 3)

The send button SHALL do what Enter does.

While the menu shows rows (nothing typed after "/", or at least one match), Enter picks, so the send button SHALL be inactive: the look of the empty state ("Message box":

`aria-disabled="true"`, no plate, the arrow in `border-strong`, no hover change, no press scale, no gesture), the tooltip "Pick an idea", and a click that changes nothing and leaves the menu open.

#### Scenario: Rows are shown

- **WHEN** the menu is open with rows, with the query empty or "rev"
- **THEN** the send button has `aria-disabled="true"`, its tooltip says "Pick an idea", and clicking it sends nothing and leaves the menu open

### Requirement: Send follows Enter with the ideas menu (2 of 3)

While the menu shows the message "No ideas match" or is closed (Escape or Tab keep the text), Enter sends the text as typed, so the send button SHALL be active ("Send") and a click sends it.

The reason text comes from the one function of the box's state (`sendDisabledReason`), which gains the state "an ideas menu with rows is open", ranked after "busy" and before nothing.

#### Scenario: No match

- **GIVEN** the field holds "/xyz" and the menu says "No ideas match “xyz”. Enter sends it as typed."
- **THEN** the send button is active with the tooltip "Send", and both Enter and a click send "/xyz" as typed

### Requirement: Send follows Enter with the ideas menu (3 of 3)

A message such as "/rev" SHALL never reach the model by accident through a pick: the model only receives what a send sends.

#### Scenario: Closed with Escape

- **GIVEN** the field holds "/rev" and the person pressed Escape
- **THEN** the send button is active and Enter sends "/rev"

#### Scenario: After a pick

- **WHEN** the person picks "Revenue per month"
- **THEN** the menu is closed, the send button is active, and a click or Enter sends "Revenue per month"

### Requirement: The Ideas button (1 of 4)

The field SHALL hold, at its bottom left, a ghost `IconButton` named "Ideas" with the `lightbulb` icon (`aria-label` "Ideas", the tooltip "Ideas" and the shortcut "/", written "Ideas  /", with the "/" as a key hint).

It SHALL type a "/" into the field at the caret and open the same menu: when the character before the caret is not the start of the text or a whitespace, a space is inserted first.

It SHALL move focus to the field, with the caret after the "/".

#### Scenario: Click the button in an empty field

- **WHEN** the person clicks "Ideas" in an empty field
- **THEN** the field holds "/", the caret is after it, focus is in the field, and the menu is open with the sections

### Requirement: The Ideas button (2 of 4)

With the menu already open, it SHALL leave it open and return focus to the field.

It SHALL be shown wherever the field is shown and a person can send, on the start screen (beside the source trigger, which keeps its place at the bottom left) and in the panel, and it SHALL NOT be shown for a person who cannot send.

The button SHALL NOT take part in the draft's text other than by typing the "/".

#### Scenario: Click after a word

- **GIVEN** the field holds "Show" with the caret at its end
- **WHEN** the person clicks "Ideas"
- **THEN** the field holds "Show /" and the menu is open

#### Scenario: The tooltip

- **WHEN** the person hovers or focuses "Ideas"
- **THEN** the tooltip reads "Ideas" with the hint "/"

### Requirement: The Ideas button (3 of 4)

The placeholders SHALL be: the panel's "Ask for a change, or type / for ideas" (in place of "Ask for a change"); the start screen's and the empty dashboard's "Describe the dashboard you want, or type / for ideas" (in place of "e.g. revenue by month and the latest orders" and of "Describe the dashboard you want").

The placeholder of a scoped message ("Describe a change to this widget") and of an open question ("Or type your answer") SHALL NOT change.

#### Scenario: Placeholders

- **WHEN** the panel of a dashboard with a widget is open with an empty field, and then the start screen of a new draft
- **THEN** the placeholders are "Ask for a change, or type / for ideas" and "Describe the dashboard you want, or type / for ideas"

### Requirement: The Ideas button (4 of 4)

The texts "Ask for a change" of the motion scenarios of `dashboard-start-screen` name the start of the placeholder; the draw-in of "Small text is drawn in" applies to the whole placeholder.

The `layout-grid` icon in the rows of the chat summary SHALL stay: there it means "widgets".

#### Scenario: Not for a viewer

- **WHEN** a viewer opens a dashboard that has a conversation
- **THEN** there is no field and no "Ideas" button

#### Scenario: The summary row keeps its icon

- **WHEN** a chat row says "6 widgets"
- **THEN** it shows `layout-grid`, not `lightbulb`

### Requirement: Ideas come from the source, with no model call (1 of 7)

The rows of the menu SHALL be built in code from the column names and types of the source and the catalog by the same generator as the start-screen idea cards (`suggestPrompts` of `@paneloom/model`: same readable names, same rules for ids, redacted columns and categories, same text for the same idea, apart from the table name of "Ideas come from the source, with no model call" 5 of 7), with no model call, no prompt, no value from the data and nothing billed.

#### Scenario: The same texts as the cards

- **GIVEN** a source whose cards are "Total amount", "Amount per month", "Amount by status" and "Latest orders"
- **WHEN** the menu opens
- **THEN** each of these four texts is the first row of its section

### Requirement: Ideas come from the source, with no model call (2 of 7)

Opening the menu and picking a row SHALL be read-only: the one request is `GET /api/v1/sources/{id}/suggestions?all=true`, a read of the schema, and it SHALL NOT call the model, write anything or store anything.

#### Scenario: More than four

- **GIVEN** a table with the measures `amount` and `quantity` and the categories `status` and `region`
- **WHEN** the menu opens
- **THEN** "Numbers" holds "Total amount" and "Total quantity", and "Breakdowns" holds "Quantity by status", "Amount by status", "Quantity by region" and "Amount by region" (in that order: the measure of the start-screen card first, so the first idea of each type is the card's)

### Requirement: Ideas come from the source, with no model call (3 of 7)

`suggestPrompts` SHALL take an option `all` that lifts the limit of four ideas and the single main table. With `all`, for every table in schema order (the main table of "Suggestions come from numeric columns" first, the others after it in schema order), and with the columns usable as there:

- `KpiCard`: "Total <measure>" for each measure; with no measure, "Number of <rows>";

#### Scenario: Two tables

- **GIVEN** the tables `orders` and `refunds`, each with a measure and a time column
- **WHEN** the menu opens
- **THEN** it holds the ideas of both, those of the main table first in each section

### Requirement: Ideas come from the source, with no model call (4 of 7)

With `all` the generator SHALL also give:

- `LineChart`, when the table has a time column: "<Measure> per month" for each measure, with the first time column; with no measure, "Number of <rows> per month";

- `BarChart`, for each category: "<Measure> by <category>" for each measure; with no measure, "Number of <rows> by <category>";

- `DataTable`: "Latest <rows>" when the table has a time column, else "Top 10 <rows> by <measure>" for the first measure; none with neither.

#### Scenario: No model request

- **WHEN** the person opens the menu, types a query and picks a row
- **THEN** the only request sent is `GET /api/v1/sources/{id}/suggestions?all=true`, once; no request goes to `/chat`, to the model or to a provider, and nothing is stored

### Requirement: Ideas come from the source, with no model call (5 of 7)

Repeated texts are ruled by "Repeated idea texts carry the table name". The ideas of the four start-screen cards SHALL be the first of each type in the result, with the same text before any table name. Without `all`, the result is as before (at most four, one per type). The API's default answer, `GET /sources/{id}/suggestions`, SHALL NOT change; `all=true` needs the same `use` on the source and answers the same errors.

#### Scenario: Loading

- **WHEN** the person types "/" while the request of the ideas still runs
- **THEN** the menu shows "Loading ideas…" and Enter sends the text as typed

### Requirement: Ideas come from the source, with no model call (6 of 7)

The panel SHALL request the list when the menu opens for the first time, keep it for the source while the page stays on that source, and request it again after the source changes.

While the request runs the menu SHALL show the `MenuMessage` `loading` "Loading ideas…" (and Enter sends as typed).

#### Scenario: Repeated texts carry the table name

- **GIVEN** the tables `orders` and `refunds` that both yield "Total amount", and only `orders` yields "Total quantity"
- **WHEN** the menu opens
- **THEN** "Numbers" holds "Total amount, orders", "Total quantity" and "Total amount, refunds", and no plain "Total amount"

#### Scenario: Duplicate texts are one

- **GIVEN** two tables whose readable names are both "orders", each yielding "Total amount"
- **WHEN** the menu opens
- **THEN** "Total amount" shows once, with no table name

#### Scenario: The default answer is unchanged

- **WHEN** `GET /sources/{id}/suggestions` is called without `all`
- **THEN** it answers at most four suggestions, as before

### Requirement: Ideas under a clarifying question with no options (1 of 3)

When the latest answer is a clarifying question with no options from the model, up to three ideas of the source SHALL show under it as `ChatOptions` buttons (secondary `s`, as in "Clarify"), followed by a ghost `Button` of size `s` "More ideas" with the `lightbulb` icon.

#### Scenario: A question with no options

- **GIVEN** the latest answer is a question with no options and the source has four ideas
- **THEN** three secondary buttons with the first three ideas and the ghost "More ideas" with `lightbulb` show under it

### Requirement: Ideas under a clarifying question with no options (2 of 3)

The ideas SHALL be chosen as in "Ideas under an answer about the data": the suggestions of the source (the default answer, not `all`), in the order the API returns them, without those a widget of the dashboard already carries as its title, at most three.

A click on an idea SHALL send it as a message, as an option does.

A click on "More ideas" SHALL do what the Ideas button does ("The Ideas button").

When the model gave options, only those SHALL show, as today.

#### Scenario: A pick sends

- **WHEN** the person clicks one of the three buttons
- **THEN** its text is sent as a message and the buttons are gone

### Requirement: Ideas under a clarifying question with no options (3 of 3)

With no idea left, only "More ideas" shows.

They SHALL show only under the latest answer, only for a person who can edit, only while no turn runs, and be gone once a message is sent.

The placeholder "Or type your answer" does not change.

Nothing is stored and the prompt and the shape of the answer do not change.

#### Scenario: More ideas

- **WHEN** the person clicks "More ideas"
- **THEN** the field holds "/" with focus in it and the ideas menu is open, and nothing is sent

#### Scenario: The model gave options

- **GIVEN** the question has two options of its own
- **THEN** only those two show; no idea and no "More ideas"

### Requirement: Accessibility, themes and widths of the ideas menu (1 of 5)

While the menu shows rows, the field SHALL keep its native role (`textbox`:

ARIA in HTML allows no other for a `textarea`) and carry `aria-autocomplete="list"`, `aria-controls` naming the listbox, `aria-haspopup="listbox"` and `aria-activedescendant` naming the active option's `id`; with the menu closed or showing only a message these attributes SHALL be absent.

#### Scenario: The a11y tree

- **WHEN** the menu is open with rows and the second is active
- **THEN** the field has `aria-activedescendant` equal to the `id` of the second option, `aria-controls` equal to the listbox's `id`, the listbox is named "Ideas", the options are named by their text, and exactly one has `aria-selected="true"`

### Requirement: Accessibility, themes and widths of the ideas menu (2 of 5)

The list SHALL be a `role="listbox"` named "Ideas"; a section SHALL be a `role="group"` named by its label; a row SHALL be a `role="option"` named by its text with `aria-selected="true"` on the active one only.

The no-match, loading and empty messages SHALL be in a polite live region.

When the active row changes, `aria-activedescendant` SHALL change with it.

#### Scenario: Closed

- **WHEN** the menu is closed, or shows only "No ideas match"
- **THEN** the field has no `aria-activedescendant`, no `aria-controls` and no `aria-haspopup`

### Requirement: Accessibility, themes and widths of the ideas menu (3 of 5)

Colours SHALL be tokens only, in light and dark: the text of rows and messages SHALL reach 4.5:1 on `surface-popover` and on `surface-hover`, and the a11y check (axe) SHALL pass with no new allowlist entry.

The menu SHALL open over a menu-open motion no longer than `ComboboxMenu` has (a fade and a 4 px rise, `motion-duration-fast`); under `prefers-reduced-motion: reduce` it SHALL appear and leave with no `transform`, by a fade or at once. Changing the active row has no motion.

#### Scenario: Reduced motion

- **GIVEN** `prefers-reduced-motion: reduce`
- **WHEN** the menu opens and closes
- **THEN** it has no `transform` animation

### Requirement: Accessibility, themes and widths of the ideas menu (4 of 5)

The menu SHALL be as wide as the field, with its left edge at the field's, and SHALL lie inside the viewport with no horizontal scroll at 320 px, in the sheet of a narrow window too (the field there is the sheet's width).

It SHALL open above the field; it SHALL open below only when the room above is less than 3 rows and the room below is larger.

Rows SHALL keep one line with an ellipsis.

#### Scenario: Both themes

- **WHEN** the menu is shown in light and dark
- **THEN** the text contrast is at least 4.5:1 on `surface-popover` and on `surface-hover`, and axe passes

### Requirement: Accessibility, themes and widths of the ideas menu (5 of 5)

On a narrow window the on-screen keyboard shrinks the viewport: the menu SHALL stay inside the visible area and shrink with it.

#### Scenario: A 340 px panel and a 320 px window

- **WHEN** the menu opens in the 340 px panel, and in the sheet at a 320 px window
- **THEN** it is as wide as the field, inside the viewport, the page has no horizontal scroll, and a long row ends with an ellipsis

### Requirement: A source with no ideas, or a failed request

With a failed request, or a source with no idea, the menu SHALL show the `MenuMessage` `empty` of "No ideas match" when there is a query, and with no query "No ideas for this source. Enter sends it as typed.". Nothing else SHALL change and no error SHALL show.

#### Scenario: No ideas for the source

- **GIVEN** a source whose request fails, or whose tables have no usable column
- **WHEN** the person types "/"
- **THEN** the menu shows "No ideas for this source. Enter sends it as typed.", Enter and Send send "/" as typed, and no error appears

### Requirement: Repeated idea texts carry the table name

With `all`, ideas of different tables with the same text (case-insensitive) SHALL all stay, each with ", <table>" added: "Total amount, orders". <table> is the table's whole readable name, written as inside a sentence, never the raw name. Other ideas SHALL NOT change. Ideas equal in text and table name SHALL be one (the first stays). The limit of 500 ideas SHALL NOT change.

#### Scenario: Only repeats are named

- **GIVEN** `orders` and `refunds` both yield "Total amount", and only `orders` yields "Total quantity"
- **WHEN** the menu opens
- **THEN** "Numbers" holds "Total amount, orders", "Total quantity" and "Total amount, refunds"

### Requirement: The layout of a finding's actions

The actions row SHALL be aligned to the right of the panel: `Keep separate`, `Edit name`, `Review each`, `Review top 5` on the left (`ghost`), the main action last (`Merge`, `Merge all <N>`, `Merge the rest`, `Add to “<name>”`; `secondary`), all size `s`. `Edit name` opens the name field inside the card. A pick in flight disables the row; a `409` `finding_decided` shows the other pick's result. A new finding is announced as any new answer.

#### Scenario: A pick on an old card

- **GIVEN** an open finding with later messages below it
- **WHEN** the editor presses `Merge`
- **THEN** the card is marked merged where it is, and the pick and its answer are added at the end

### Requirement: The result of a pick

A result (outcome `merged`) SHALL be drawn as a person's message (the pick), then the answer with an inert change row in the style of the others (icon, “<column> · <n> spellings”, the action word “merged”, no dash) and the actions line “Version N” with Undo, as for any change.

#### Scenario: A merge

- **WHEN** the editor presses `Merge`
- **THEN** the pick, the answer, the change row and “Version N” with Undo follow

### Requirement: Groups merged in another dashboard fold into one line

The groups of a finding that are `merged` with `elsewhere: true` SHALL show together as one quiet line, "Merged in another dashboard.", in place of their cards and buttons. The other groups are unchanged.

#### Scenario: The only group

- **GIVEN** the finding's one group was merged in another dashboard
- **THEN** the finding shows its question and "Merged in another dashboard.", with no card and no button

### Requirement: Valid new widgets are kept

When a turn ends without a valid answer (not by Stop) but an answer of it held changes whose only faults are in new widgets, the turn SHALL store the valid changes. Its text SHALL be "Added {m} of {n} widgets. {k} could not be built.", where `n` is the most new widgets any answer of the turn listed, `m` those stored and `k` those that failed validation. Such a message SHALL NOT be marked `repaired`.

#### Scenario: Three broken of twelve

- **WHEN** the answer and its repair both add 12 widgets of which 3 are not valid
- **THEN** 9 are stored and the answer says "Added 9 of 12 widgets. 3 could not be built."

#### Scenario: A broken replacement

- **WHEN** a widget already on the dashboard is replaced by an invalid one, also in the repair
- **THEN** nothing is stored and the turn fails as before

#### Scenario: Every new widget broken

- **WHEN** an answer only adds widgets and none is valid, also in the repair
- **THEN** nothing is stored and the turn fails as before

### Requirement: New widgets past the limit are left out

New widgets that would take the dashboard past 24 SHALL be left out, in the order of the answer, before validation; replacements SHALL still apply. The text SHALL be "Added {m} of {n} widgets. A dashboard can hold up to 24." When some also failed validation, "{k} could not be built." SHALL stand between the two sentences.

#### Scenario: More than fits

- **GIVEN** a dashboard of 20 widgets
- **WHEN** an answer adds 12 valid widgets
- **THEN** the first 4 are stored and the answer says "Added 4 of 12 widgets. A dashboard can hold up to 24."

#### Scenario: A full dashboard

- **GIVEN** a dashboard of 24 widgets
- **WHEN** an answer only adds widgets
- **THEN** nothing changes, the answer is "A dashboard can hold up to 24 widgets. Remove one to add another." and no Retry is shown

### Requirement: The answer says how much room is left

When a stored answer added a widget and the dashboard then has room for 4 or fewer, the message SHALL carry `detail.room` and the panel SHALL show, among the notes of the answer, "You can add {room} more widgets to this dashboard." ("1 more widget" for one), or "This dashboard is full: 24 widgets." when `room` is 0. The line SHALL stay after a reload.

#### Scenario: Four left

- **WHEN** an answer takes a dashboard from 18 to 20 widgets
- **THEN** the answer shows "You can add 4 more widgets to this dashboard."

#### Scenario: Full

- **WHEN** an answer takes a dashboard to 24 widgets
- **THEN** the answer shows "This dashboard is full: 24 widgets."

#### Scenario: Plenty of room

- **WHEN** an answer takes a dashboard to 19 widgets, or only replaces a widget
- **THEN** there is no such line

### Requirement: A request that is too big says so

A turn that fails with `prompt_too_large` SHALL show "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time." with no Retry button, and the request SHALL be back in the field.

#### Scenario: Too big

- **WHEN** a turn fails with `prompt_too_large`
- **THEN** that text shows with the red icon, there is no Retry and the request is in the field

### Requirement: The words of the looked-at line

With `n` the length of `tables`, the line SHALL be, for `via` `model`: "Looked at {n} of {total} tables: {the first three names}{ and {k} more}. To use another table, name it in your message."; for `filter` the same with ", matched by name" after "tables"; for `order`: "Looked at the first {n} of {total} tables. Name the table you mean in your message."

#### Scenario: Matched by name

- **WHEN** `selection` is `{ via: "filter", tables: ["orders"], total: 90 }`
- **THEN** the line is "Looked at 1 of 90 tables, matched by name: orders. To use another table, name it in your message."

### Requirement: Beside the inspector

When the inspector sits beside the canvas, the rows SHALL be drawn again for the canvas width (`widget-inspector` "Grid by canvas width"), and once they have settled the selected widget SHALL be scrolled into view (`block: "nearest"`). The Ask AI panel SHALL NOT collapse by itself when the inspector opens.

#### Scenario: The panel stays

- **WHEN** the inspector opens beside the canvas
- **THEN** the Ask AI panel is as open as before

### Requirement: The row finding card

The panel SHALL draw `propose_rows` as the question, then a card in the look of the spelling merge: header “After today” or the value, and “<n> of <total> rows”; the effect text; one right-aligned row `Show rows`, `Keep` (`ghost`), `Exclude` (`secondary`), size `s`. Buttons show only on the latest undecided row finding, while no turn runs, to a person who can edit. A pick in flight disables them.

#### Scenario: An editor

- **WHEN** 3 future tickets of 8,978 are found
- **THEN** the card reads “After today” and “3 of 8,978 rows”, with the three buttons in order

#### Scenario: Decided

- **WHEN** the finding is decided
- **THEN** its card has no buttons

#### Scenario: Excluded

- **WHEN** an editor presses `Exclude`
- **THEN** the answer ends with “Version N” and Undo, as any change

### Requirement: The effect text of the card

The text SHALL be “Excluding them changes the numbers in this dashboard and <k> other(s). The rows stay in your file, so you can include them again.”, and with no other dashboard “… the numbers in this dashboard.” For a value, “They raise the averages.” or “They raise the total.” comes first. A database source says “database” for “file”. One row reads “it”.

#### Scenario: One other dashboard

- **WHEN** `others` is 1
- **THEN** the first sentence ends “in this dashboard and 1 other.”

### Requirement: The Show rows dialog

`Show rows` SHALL open a 1040 px dialog titled with the finding (“3 tickets dated after today”). The finding's column comes first, on `surface-sunken` in `body-strong`. Under the table: “All <n> rows. Values as in the file.” or “First 20 of <n> rows. Values as in the file.” (“database” for a database). Values are not formatted. The table header stays while the rows scroll. In a narrow window the table scrolls sideways and the first column stays.

#### Scenario: Many rows

- **WHEN** the finding covers 164 rows
- **THEN** 20 show, over “First 20 of 164 rows. Values as in the file.”

#### Scenario: The header stays

- **WHEN** 20 rows are scrolled down in a low window
- **THEN** the column names are still visible above the rows

### Requirement: The footer of the Show rows dialog

The footer SHALL hold, on one row, the line about the rows at the left and `Keep` (`secondary`) and `Exclude` (`primary`), size `m`, at the right. Where they do not fit on one row the line goes above and the buttons stay side by side; they stack only when the two do not fit the width together. They do what they do on the card and close the dialog. Close, `Esc` and the scrim change nothing.

#### Scenario: Closed

- **WHEN** the person presses `Esc`
- **THEN** no decision is stored

#### Scenario: A 400 px window

- **WHEN** the dialog is shown in a 400 px window
- **THEN** `Keep` and `Exclude` are side by side, under the line about the rows

### Requirement: Change source stands alone

Under the latest answer there SHALL be no "Source: <name>" text: only the button "Change source" (ghost, size `s`, `chevron-down` at the right), under the answer's options, starting 8 px left of the answer so that its text is on the answer's axis. Everything "A source change in the chat" says of "the line" and "the line and the button" is true of the button alone; an error shows under it.

#### Scenario: Under a question

- **WHEN** "Change source" is offered under a question with options
- **THEN** the panel shows the options and then the button with a chevron, and no source name; the button's text starts where the answer's text does

#### Scenario: After a change

- **WHEN** the person chooses "CRM"
- **THEN** the meta line under the title names "CRM" and the chat shows no source name

### Requirement: Escape closes the sheet

Under 1024 px `Escape` pressed in the Ask AI sheet SHALL close it, unless a menu or a dialog takes the key.

#### Scenario: Escape

- **WHEN** the person presses Escape in the message box with no menu open
- **THEN** the sheet closes

### Requirement: Show rows says how yes/no values are shown

For a CSV whose shown rows hold a boolean, the note under the `Show rows` table SHALL end “Values as in the file; yes/no values are shown as true/false.”. Without one it SHALL stay “Values as in the file.”.

#### Scenario: A yes/no column

- **WHEN** the rows of a CSV hold `false`
- **THEN** the note says that yes/no values are shown as true/false

### Requirement: The source menu's size and type

The menu of the source trigger SHALL be 307 px wide (less in a narrower window), its rows 48 px with the name in `body` and the meta in `label`, and its search field and actions in `body`, in place of the 280 px of the `SelectMenu` (Figma 673:27148).

#### Scenario: Source menu

- **WHEN** an admin opens the source menu on the start screen
- **THEN** it is 307 px wide and a source row with a one-line name is 48 px high

### Requirement: One focus ring in the message field

The field of `MessageBox` SHALL show its focus ring and focused border only while its text input has focus. While Send, Stop, the source trigger or Ideas has keyboard focus, only that button SHALL show a ring. This holds on the start screen and in the panel.

#### Scenario: Tab to Send

- **WHEN** the person tabs from the text input to Send, on the start screen and in the panel
- **THEN** the ring leaves the field and only Send has one

#### Scenario: The ideas menu

- **WHEN** the ideas menu is open and focus is in the text input
- **THEN** the field keeps its ring

### Requirement: Answers that cover different rows

A question with `coverage` SHALL show its options as `ChatOption` buttons, one per row, the full width of the chat, `space-2` apart. The first line is the option, the second what it covers. The text SHALL wrap and never be cut. All options of a question look the same. A pick SHALL post the first line as the person's message, and the options go. The accessible name holds both lines.

#### Scenario: Three answers

- **WHEN** a question about the basis of sales has `coverage` in a 340 px panel
- **THEN** three stacked buttons of equal width show, each with two lines

#### Scenario: A pick

- **WHEN** the person picks "Only amounts without VAT"
- **THEN** their message reads "Only amounts without VAT", with no count

### Requirement: The second line of an answer

The second line SHALL read "<rows> of <total> rows", or "All <total> rows" when it covers all, with grouped digits; then ", <months>" when the entry has dates, as "Jan–Aug", with the year when the table's dates cross a calendar year; then ", mixed" when the entry is `mixed`. Code writes it from `coverage`, never the model.

#### Scenario: Part of the year

- **WHEN** an entry has 2,096 of 3,044 rows from January to August
- **THEN** the line reads "2,096 of 3,044 rows, Jan–Aug"

#### Scenario: Everything

- **WHEN** the option has no filter
- **THEN** the line reads "All 3,044 rows, mixed"

#### Scenario: No rows

- **WHEN** a filter keeps none
- **THEN** the line reads "0 of 3,044 rows"

### Requirement: The look of ChatOption

`ChatOption` SHALL be a button with a 1 px `border-control` border, `radius-control`, `space-2` padding on all sides and the `surface-default` fill. The first line is `control` in `text-default`, the second `label` in `text-muted`, both 12/16, on the left. Hover is `surface-hover`; focus is the focus ring of a secondary `Button`; both themes use the same tokens.

#### Scenario: The size

- **WHEN** both lines fit on one line each
- **THEN** the button is 50 px high

#### Scenario: Focus

- **WHEN** the option is reached with Tab
- **THEN** it shows the focus ring, and Enter or Space picks it
