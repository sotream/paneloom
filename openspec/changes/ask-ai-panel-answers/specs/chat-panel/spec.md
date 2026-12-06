## MODIFIED Requirements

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

### Requirement: One conversation builds and edits

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today, with every empty row closed. A removal SHALL happen only when the person applies the proposal. When a removal is applied, the version it stores SHALL have every empty row closed, the ones the removal empties and the ones that were already empty before: a row index that no remaining widget covers (`row` to `row + h - 1`) SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`, keeping its `col`, `w`, `h` and the order of the widgets. A `Filter` that goes with the removal because all its targets were removed counts as removed; a `Filter` that stays with fewer targets moves nothing. A space beside a remaining widget SHALL stay as it is. The closed `layout` SHALL be stored in the version (not only drawn), so the canvas, the export and a share agree. The rule SHALL be one pure function of the widgets after the removal. The same rule closes every empty row of a change a message stores: a version saved from a model answer is stored closed (see `generation-api` "A version saved from a model answer has no empty row"). Undo SHALL return the version before, with its layouts unchanged.

#### Scenario: The first message

- **WHEN** a new empty dashboard gets the message "Monthly revenue by plan"
- **THEN** the model's widgets are added, a version is stored and the changed widgets are highlighted

#### Scenario: A removal

- **WHEN** the model proposes removing two widgets
- **THEN** the panel lists them as change rows with no action word and, only if this is the latest answer, the button "Remove 2 widgets", and nothing is removed until the person presses it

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

#### Scenario: A change that leaves a gap

- **WHEN** the model's change replaces a chart and its answer leaves rows 2 and 3 empty with a table at row 4
- **THEN** the stored version has the table at row 2 and the panel shows the stored dashboard

#### Scenario: A change closes an old gap

- **GIVEN** the stored dashboard has an empty row 5
- **WHEN** a message stores a change to a widget in row 0
- **THEN** the widgets below row 5 are stored one row up and Undo returns the version before with the gap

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

## ADDED Requirements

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

#### Scenario: An older change

- **WHEN** the panel shows an answer of version 5 while the dashboard is at version 7
- **THEN** its actions line shows "Version 5" and no Undo

### Requirement: Undone takes the place of Undo

After Undo the actions line SHALL read "Version N · Undone" in `label` and `text-muted`: "Undone" takes the place of the Undo button, and it is text, not a control.

#### Scenario: After Undo

- **WHEN** a turn is undone and its added widget leaves the dashboard
- **THEN** the row keeps its icon and text, has no hover fill, cannot be focused and does nothing on click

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

The options of a clarifying question SHALL stay `Button` of size `s`, secondary, and wrap onto more lines when they do not fit; they are shown under the latest answer only, while no turn runs. While such a question is open, the placeholder of the field SHALL be "Or type your answer".

#### Scenario: Options wrap

- **WHEN** a question has three long options in a 340 px panel
- **THEN** they are secondary `s` buttons that wrap onto further lines

#### Scenario: The placeholder under an open question

- **WHEN** the latest message is a question with options
- **THEN** the field's placeholder is "Or type your answer", and after the person answers the usual placeholder returns

### Requirement: A removal proposal

The rows of a removal proposal SHALL be change rows with no action word. Only under the latest answer, for a person who can edit, the panel SHALL show one `Button` of size `s`, secondary (no red), "Remove N widgets" ("Remove 1 widget" for one). An older proposal SHALL keep its rows with no button and no mark. There SHALL be no Dismiss.

#### Scenario: The latest proposal

- **WHEN** the latest answer proposes removing two widgets
- **THEN** its rows have no action word and under them a secondary `s` button "Remove 2 widgets" is shown, and there is no Dismiss

#### Scenario: An older proposal

- **WHEN** the person sends another message after a proposal
- **THEN** the proposal keeps its rows, with no button and no mark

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
