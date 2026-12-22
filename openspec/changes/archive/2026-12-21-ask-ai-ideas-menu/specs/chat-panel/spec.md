## ADDED Requirements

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

The rows of the menu SHALL be built in code from the column names and types of the source and the catalog by the same generator as the start-screen idea cards (`suggestPrompts` of `@paneloom/model`: same readable names, same rules for ids, redacted columns and categories, same text for the same idea), with no model call, no prompt, no value from the data and nothing billed.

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

Two ideas with the same text, compared case-insensitively, SHALL be one (the first stays). The ideas of the four start-screen cards SHALL be the first of each type in the result, with the same text. Without `all`, the result is as before (at most four, one per type). The API's default answer, `GET /sources/{id}/suggestions`, SHALL NOT change; `all=true` needs the same `use` on the source and answers the same errors.


#### Scenario: Loading

- **WHEN** the person types "/" while the request of the ideas still runs
- **THEN** the menu shows "Loading ideas…" and Enter sends the text as typed

### Requirement: Ideas come from the source, with no model call (6 of 7)

The panel SHALL request the list when the menu opens for the first time, keep it for the source while the page stays on that source, and request it again after the source changes.

While the request runs the menu SHALL show the `MenuMessage` `loading` "Loading ideas…" (and Enter sends as typed).

#### Scenario: Duplicate texts are one

- **GIVEN** two tables that both yield "Total amount"
- **WHEN** the menu opens
- **THEN** "Total amount" shows once, from the first table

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
