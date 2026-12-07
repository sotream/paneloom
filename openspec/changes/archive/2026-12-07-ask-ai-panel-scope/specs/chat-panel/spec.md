## MODIFIED Requirements

### Requirement: Selected-widget scope

A widget SHALL become the scope by a click on its body, Show query or Edit. The selected widget and the scope chip are one state: the card is drawn selected (the shell's own selected state; the fill `accent-wash` is the highlight of a widget changed through the chat only) exactly while the panel shows the chip, and the inspector, when it is open, is on that widget. The panel SHALL show the chip above the message box: the widget's type glyph (16 px, the icon of its type as a change row draws it: `hash`, `chart-line`, `chart-bar`, `table-2`, `funnel`), its title and a clear control ("▤ Sales by category ×"). A click on the glyph or the title SHALL scroll the canvas so that the widget is in view (`block: "nearest"`, no smooth scroll under reduced motion) and peek it for about 1 s (the widget is selected, and "Peek" of `widget-shell` lets `selected` win, so the visible result is the scroll); it SHALL NOT clear or change the selection. On hover the chip's border SHALL become `text-muted`. The field's placeholder with a widget selected SHALL stay "Describe a change to this widget". The state SHALL be cleared by the chip's × , by a click on the empty canvas (the page around and between the cards, not a card, the filter bar or the inspector) and by Escape (unless a dialog, a menu or a list that has focus takes the key), and clearing it SHALL close the inspector. A message SHALL then change only that widget, with its pinned fields restored. With no widget selected a message MAY add, replace or propose removing any widgets, and a pinned field SHALL still not change. When the selected widget leaves the dashboard (Undo, a version restored from History, a removal), the chip SHALL go with no message. A request already sent SHALL keep its widget when the selection changes afterwards. A request to add a widget sent while one is selected SHALL get the model's text answer and no extra button.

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
- **THEN** the answer is the model's text and there is no extra button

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

### Requirement: The panel as drawn

The expanded panel SHALL have a header 48 px high with "Ask AI" in `title` at the left and the collapse button at the right (`space-4` before the title, `space-3` after the button), under a 1 px `border-default` line. The composer SHALL have `space-4` around it and `space-3` above, a 1 px `border-default` line above it, the message box 72 px high when empty (it grows to 8 lines as before), the placeholder in `text-subtle` and the typed text in `body` (13/20). The composer SHALL show no source (no chip and no "Source:" line, see "Message box") and, under the box, the visibility note "Visible to everyone with access to this dashboard." in `label` and `text-subtle`. The collapsed panel SHALL be a 48 px strip with one button (the `sparkles` icon, "Open Ask AI") at its top and the working dots (on a plate) at that button's top right corner while the AI works, or one 8 px `accent-fill` dot when an answer or an error arrived while it was collapsed, as "Collapse" says. The measures 340 and 48 stay the designer's measures with no token.

#### Scenario: The composer

- **WHEN** the panel of a dashboard with a source "Sales CRM" is open
- **THEN** the composer shows no "Sales CRM" chip, and below the box a line reads "Visible to everyone with access to this dashboard."

#### Scenario: Unread

- **WHEN** an answer, or an error, arrives while the panel is collapsed
- **THEN** an 8 px still dot shows at the top right corner of the "Open Ask AI" button, and it goes when the panel is opened

## ADDED Requirements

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
