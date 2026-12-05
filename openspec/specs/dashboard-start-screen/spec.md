# dashboard-start-screen Specification

## Purpose
TBD - created by archiving change dashboard-start-screen. Update Purpose after archive.

## Requirements

### Requirement: When the start screen shows

A dashboard page SHALL be in one of three layouts, decided by whether the dashboard has a widget, whether it has a conversation (at least one stored chat message, or a turn in flight on this page) and whether the person can send to it (an `editor` or `admin` whose `level` on the dashboard is at least `edit` and whose source list holds the dashboard's source; on a draft the role alone):

- **The start screen**: no widget and no conversation, and the person can send. This is a draft (`#/dashboards/new`) and a stored dashboard that never had a turn. The page SHALL show no Ask AI panel (no panel, no collapsed strip, no sheet button) and no meta line under the title; the canvas area holds the start screen of "The data step" or "The describe step".
- **Start from an idea**: no widget, a conversation, and the person can send (every widget was removed, or the turns never added one). The page SHALL show the Ask AI panel as on any dashboard, and its canvas SHALL show `paneloom-07`, the heading "Start from an idea", the line "Pick one to put it in the Ask AI field, then change it as you like." and the idea cards of "Idea cards", 2 × 2.
- **The empty dashboard of a viewer**: no widget, and the person cannot send (a `viewer`, or an editor with `view` on it, or one who cannot use its source). The canvas SHALL show `paneloom-07` and the line "This dashboard is empty.", with no card, no button and no other call to action. When the dashboard has no conversation, the page SHALL show only the canvas: no Ask AI panel, no collapsed strip and no panel toggle (no "Open Ask AI" button, no sheet button). When it has a conversation, the Ask AI panel follows "Message box" of `chat-panel` for a person who cannot send, as today.

A dashboard with a widget SHALL show the dashboard layout as today. On a stored dashboard the layout SHALL NOT be decided before the dashboard and its conversation are loaded; until then the canvas shows the loading state of the page and no panel.

#### Scenario: A new dashboard

- **WHEN** an editor with a source opens `#/dashboards/new`
- **THEN** the page has no region named "Ask AI", no button "Open Ask AI", no meta line under the title, and the canvas shows the start screen

#### Scenario: A stored dashboard that never had a turn

- **GIVEN** a dashboard stored empty earlier, with no chat message
- **WHEN** an editor opens it
- **THEN** the page shows the start screen with no Ask AI panel, and the title and the ⋯ button of a stored dashboard

#### Scenario: Every widget removed

- **GIVEN** a dashboard whose conversation added two widgets that were later removed
- **WHEN** an editor opens it
- **THEN** the Ask AI panel shows the conversation, and the canvas shows `paneloom-07`, "Start from an idea", "Pick one to put it in the Ask AI field, then change it as you like." and up to four idea cards in two columns

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard with no widget and a conversation
- **THEN** the canvas shows `paneloom-07` and "This dashboard is empty.", and no idea card, no field and no button; the panel shows the conversation and the line "You can view this conversation but can’t send messages."

#### Scenario: A viewer, no conversation

- **WHEN** a viewer opens a dashboard with no widget and no stored chat message
- **THEN** the page shows only the canvas with `paneloom-07` and "This dashboard is empty.": no region named "Ask AI", no button "Open Ask AI", no sheet button, no field, no card

### Requirement: The start screen column

The start screen SHALL be one column centred in the canvas area, at most `layout-max-readable` (720 px) wide and the full width of a narrower canvas with no horizontal scroll at 320 px. Top to bottom it SHALL hold `paneloom-07` drawn at 324 × 144 (its 432 × 192 artwork at 75%, the ratio kept; it scales down with the column when narrower), the heading in `heading` (16/24, weight 500) as an `h2`, the line in `body` and `text-muted`, then the content of its step. The spacing (Figma frame "Empty canvas — screens (#523)", 747:27074) SHALL be: illustration to heading `space-6` (24 px), heading to line `space-2` (8 px), line to the field `space-6` (24 px) and field to the idea cards `space-6` (24 px); on the data step, line to the cards `space-6` (24 px). The start screen SHALL have one illustration only.

#### Scenario: A narrow window

- **WHEN** the start screen is shown in a 320 px window
- **THEN** the column is as wide as the content box, the illustration scales down with its ratio kept, and the page has no horizontal scroll

#### Scenario: A wide window

- **WHEN** the start screen is shown in a 1440 px window
- **THEN** the column is 720 px wide and centred in the canvas area

### Requirement: The data step

While the person's source list is loaded and empty, the start screen SHALL show the heading "Start with your data" and the line "A dashboard is built on one source. Add one, then describe what you want to see." and no message field.

For an admin, under the line, two `SourceChoiceCard`s side by side (`space-3` apart; one column under 480 px; the two share the height of the taller): "Upload a CSV file" with the `file-text` icon and the line "Comma, semicolon or tab separated, up to 50 MB.", and "Connect a database" with the `database` icon and the line "PostgreSQL or MySQL, read-only. Paneloom never writes to it.". "Upload a CSV file" SHALL open the dialog "Upload CSV" of the Sources page, and "Connect a database" the Connect dialog of the Sources page with "PostgreSQL" chosen in its Type control (`source-screens`, "The Connect dialog offers a database type"), so that MySQL or MariaDB is one choice away. Both are the dialogs of the Sources page (`AddSourceDialog`), opened over the start screen: the person does not leave the page. A source stored there SHALL be stored in Sources by the same calls as on the Sources page and SHALL stay there when the draft is left. When the dialog closes on success, the same screen SHALL become "The describe step" with that source chosen, with no navigation, and focus SHALL go to the message field. Cancel, the close button or Escape SHALL close the dialog, store nothing and return focus to the card that opened it.

For anyone who is not an admin there SHALL be no card, and the line SHALL read "A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file."

While the source list is loading, or failed to load, the step SHALL NOT be shown (the page shows its loading state or its error with Try again, as today).

#### Scenario: An admin with no source

- **WHEN** an admin with no source opens `#/dashboards/new`
- **THEN** the start screen shows "Start with your data", the line, and the cards "Upload a CSV file" and "Connect a database" with their lines and icons, and no message field

#### Scenario: Upload from the start screen

- **WHEN** the admin activates "Upload a CSV file" and uploads "orders.csv"
- **THEN** the dialog "Upload CSV" opened over the page, the address is still `#/dashboards/new`, the source is listed on Sources, the screen shows "Describe the dashboard you want" with the new source chosen in the field, and focus is in the field

#### Scenario: Connect from the start screen

- **WHEN** the admin activates "Connect a database"
- **THEN** the dialog "Connect PostgreSQL" opens with "PostgreSQL" chosen in Type, and choosing "MySQL or MariaDB" there gives "Connect MySQL or MariaDB"

#### Scenario: Cancel

- **WHEN** the admin opens "Connect a database" and presses Cancel
- **THEN** nothing is stored, the data step is shown again and focus is on "Connect a database"

#### Scenario: Not an admin

- **WHEN** an editor who is not an admin, with no source, opens `#/dashboards/new`
- **THEN** the start screen shows "Start with your data", the line "A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file.", no card and no field

### Requirement: The describe step

While the person has at least one source, the start screen SHALL show the heading "Describe the dashboard you want", the line "Paneloom picks the widgets and shows the query behind every number.", the message field, and under it up to four idea cards ("Idea cards") in two columns (2 × 2, `space-3` (12 px) between them both ways, each card filling its column, so (720 − 12) / 2 wide at full width; one column under 480 px). There SHALL be no "Visible to everyone with access to this dashboard." caption on this screen (nothing is stored before the first request), no "Start with" label and no "This dashboard is saved with your first request." line.

The field SHALL be the `MessageBox` of the design system with the placeholder "e.g. revenue by month and the latest orders", the accessible name of the heading (`aria-labelledby` the heading), the 2000 character limit, Enter to send and Shift+Enter for a new line, and the send button and its reasons of `chat-panel` "Message box". Inside the field, at the bottom left, SHALL be the source trigger of "The source trigger in the field". The field SHALL have focus when the step is shown (on opening the page, and after a source was added from the data step).

The field SHALL always have a source chosen ("The source of a draft" of `chat-panel`); there is no "Choose a source" state on this screen. On a stored dashboard that never had a turn, the field and its trigger are the same, and choosing another source moves the dashboard as "New dashboard" of `chat-panel` says.

#### Scenario: The describe step

- **WHEN** an editor with the sources "Shop" and "CRM" opens `#/dashboards/new`
- **THEN** the screen shows "Describe the dashboard you want", "Paneloom picks the widgets and shows the query behind every number.", the field with the placeholder "e.g. revenue by month and the latest orders" and a source trigger inside it naming a source, and under it up to four idea cards; there is no "Visible to everyone…" caption and no "Choose a source"

#### Scenario: Focus on opening

- **WHEN** the describe step is shown on opening a draft
- **THEN** focus is in the field

### Requirement: The source trigger in the field

The source of the start screen SHALL be chosen with a trigger inside the message field, at its bottom left: a ghost `Button` of size `s` with no border, holding the source type's icon (`file-text` for `csv`, `database` for `postgres` and `mysql`, the icons of `SOURCE_TYPES`), the source's name and `chevron-down`; on hover its fill is `surface-hover`. The name SHALL be cut in the middle when it does not fit (the trigger is at most as wide as the field leaves beside the send button), with the whole name as its `title`. Its accessible name SHALL be "Data source" followed by the name. It SHALL open the source `SelectMenu` of "The source picker in Ask AI" (`chat-panel`): the same rows, order, search, the actions of an admin and their dialogs. The menu SHALL open above the trigger when there is not room for it below. Choosing a source SHALL change the source of the draft (or move a stored dashboard that never had a turn) and SHALL NOT change the text in the field; focus returns to the trigger.

#### Scenario: The trigger

- **GIVEN** a draft on the CSV source "Shop orders"
- **WHEN** the describe step is shown
- **THEN** the field holds, at its bottom left, a borderless button with the `file-text` icon, "Shop orders" and a chevron, named "Data source Shop orders", whose fill is `surface-hover` while hovered

#### Scenario: Changing the source keeps the text

- **GIVEN** the field holds "Revenue per month" and the source is "Shop"
- **WHEN** the person opens the trigger and chooses "CRM"
- **THEN** the trigger names "CRM", the field still holds "Revenue per month", the idea cards are those of "CRM", and nothing is sent

### Requirement: Idea cards

Under the field of the describe step, and on the canvas of "Start from an idea", the app SHALL show the suggestions of the dashboard's source (`chat-panel`, "Suggestions come from numeric columns") as `IdeaCard`s: up to four, in the order the API returns them, each with the glyph of its `type` and its text. With no suggestion (an empty answer or a failed request) no card and no space for one SHALL be shown; the rest of the screen is unchanged. The cards SHALL be in a `role="group"` named "Ideas".

Activating a card (a click, or Enter or Space while it has focus) SHALL put its text into the message field, replacing what is there, put the caret at the end and move focus to the field; it SHALL NOT send. On the start screen the field is the one of the describe step; on "Start from an idea" it is the message box of the Ask AI panel (the panel is opened first when it is collapsed, or the sheet when the window is narrow).

#### Scenario: A card fills the field

- **WHEN** the person activates the card "Revenue per month"
- **THEN** the field holds "Revenue per month", focus is in it with the caret at the end, and no request is sent

#### Scenario: A card on an emptied dashboard

- **GIVEN** an emptied dashboard with the Ask AI panel collapsed
- **WHEN** the person activates an idea card on the canvas
- **THEN** the panel opens, its box holds the card's text and has focus, and nothing is sent

#### Scenario: No suggestions

- **WHEN** the suggestions request fails
- **THEN** the describe step shows the heading, the line and the field and no card

### Requirement: On send the page switches to the dashboard layout

Sending the first request from the start screen SHALL switch the page to the dashboard layout at once, before any answer: the Ask AI panel appears (expanded; on a narrow window the sheet opens) with the request as the first message of the person and, under it, the answer in progress with the step "Working on your request" (a pulsing dot, as every running turn); the start screen goes, the canvas shows no illustration and no line and waits for the first widgets; and the meta line appears under the title. While the first request runs the canvas SHALL stay empty, with no skeleton and no placeholder widget, and the meta line SHALL read "<source name> · building the first widgets" (the source named as in the meta line of a stored dashboard); when the first widgets arrive the meta line is the usual one (source, widget count, update time). The field SHALL be cleared on send, as for any later request. Focus SHALL move to the message box of the panel.

For now the switch SHALL be instant, with no animation, which is also its reduced-motion behaviour. The motion of the field moving into the panel's composer is a later change, once designed.

If the request fails before anything is stored (the `POST /api/v1/dashboards` of a draft is refused, or the network fails before it answers), the page SHALL stay in the panel layout, the turn SHALL show the error and Retry as for any failed turn, and the text of the request SHALL return to the panel's message box unless the person has typed something there since. The text also goes back to the tab's draft memory (`app-navigation`, "A new dashboard is a draft until its first request"). If the dashboard was stored and the turn then fails, the error shows as for any message and the box stays as it is.

The step label "Working on your request" SHALL be the label of the running step of every turn, in place of "Reading your request".

#### Scenario: The switch

- **GIVEN** a draft on "Shop"
- **WHEN** the person types "Revenue per month" and presses Enter
- **THEN** before any response arrives the page has the region "Ask AI" with the message "Revenue per month" and the step "Working on your request", the start screen is gone, the meta line is under the title, and focus is in the panel's message box, which is empty

#### Scenario: The canvas while the first request runs

- **GIVEN** a draft on "Shop" whose first request is running
- **THEN** the canvas shows no illustration, no skeleton and no widget, and the meta line under the title reads "Shop · building the first widgets"

#### Scenario: The store fails

- **WHEN** the first request's `POST /api/v1/dashboards` is refused
- **THEN** the panel stays, the turn shows the error and Retry, the panel's message box holds "Revenue per month" again, and the address is still `#/dashboards/new`

#### Scenario: Typed meanwhile

- **GIVEN** the first request is in flight and the person typed "Orders by status" in the panel's box
- **WHEN** the store is refused
- **THEN** the box still holds "Orders by status"

#### Scenario: Reduced motion

- **WHEN** the first request is sent with `prefers-reduced-motion: reduce`
- **THEN** the switch is the same instant switch, with no transition

### Requirement: The IdeaCard component

`@paneloom/design-system` SHALL export `IdeaCard` (Figma 747:27090) with the props `text` (the request), `type` (`KpiCard`, `LineChart`, `BarChart` or `DataTable`) and `onSelect`. It SHALL be one `button` (`type="button"`) whose accessible name is its text. It SHALL hold a glyph tile 28 × 28, `surface-sunken`, `radius-control`, with a 16 px icon of its type: `hash` for `KpiCard`, `chart-line` for `LineChart`, `chart-bar` for `BarChart` and `table-2` for `DataTable` (new still icons `HashIcon` and `ChartBarIcon` of kind `status` in `icons.tsx` and `ICON_CATALOGUE`, the others the existing exports), then the text in `body` and `text-default`, on one line, cut with an ellipsis when it does not fit (the whole text is the button's `title`). The glyph is decoration (`aria-hidden`). Its frame SHALL be `surface-default`, a 1 px `border-default` and `radius-control`; on hover `border-strong`, changing over `--motion-duration-hover`; on keyboard focus `focus-ring-canvas`; it has no tilt, no rim and no press scale. Its padding SHALL be `space-3` (12 px) vertically and `space-4` (16 px) horizontally, and the gap between the tile and the text `space-3` (12 px). It SHALL have stories in light and dark: one card of each type, a long text, and the 2 × 2 group.

#### Scenario: Name and role

- **WHEN** `IdeaCard` `text="Total revenue"` `type="KpiCard"` is rendered
- **THEN** it is a `button` named "Total revenue" with the `hash` icon in a 28 × 28 tile, the icon is `aria-hidden`, and the axe check passes

#### Scenario: A long text

- **WHEN** the text is longer than the card
- **THEN** it stays on one line, ends with an ellipsis, and the card is the same height as one with a short text

#### Scenario: The bar glyph

- **WHEN** `IdeaCard` `type="BarChart"` is rendered
- **THEN** its tile shows the `chart-bar` icon

#### Scenario: Keyboard

- **WHEN** the card has focus and Enter or Space is pressed
- **THEN** `onSelect` is called once and the card shows `focus-ring-canvas` while focused

### Requirement: The SourceChoiceCard component

`@paneloom/design-system` SHALL export `SourceChoiceCard` (Figma 751:28120) with the props `icon`, `title`, `description` and `onSelect`. It SHALL be one `button` (`type="button"`) whose accessible name is its title followed by its line (the name comes from its content, so the visible text is part of the name, WCAG 2.5.3). It SHALL hold a 32 × 32 icon tile (`surface-sunken`, `radius-control`) with the icon, and beside it the title in `title` and `text-default` with `space-1` (4 px) under it the line in `label` and `text-muted`. Its frame and states SHALL be those of `IdeaCard` (`surface-default`, 1 px `border-default`, `radius-control`, `border-strong` on hover, `focus-ring-canvas` on keyboard focus, no tilt, no rim, no scale); its padding SHALL be `space-4` (16 px) and the gap between the tile and the text `space-3` (12 px). Two cards in a row SHALL be as high as the taller one. It SHALL have stories in light and dark: the two cards of the data step side by side, and one in a 320 px container.

#### Scenario: Equal height

- **WHEN** the two cards of the data step are side by side and one description wraps to two lines
- **THEN** both cards have the height of the taller one

#### Scenario: Name and description

- **WHEN** the card "Connect a database" with its line is rendered
- **THEN** it is a `button` named "Connect a database PostgreSQL or MySQL, read-only. Paneloom never writes to it." (its title, then its line), and the axe check passes

### Requirement: Accessibility of the start screen

The start screen SHALL be reachable and usable by keyboard alone, in the order: the title and the pencil button of the header, the cards of the data step or the field, its source trigger and the send button, then the idea cards. The heading of the start screen SHALL be an `h2` under the page's `h1` (the title). After the switch of "On send the page switches to the dashboard layout", focus SHALL be in the panel's message box and the person's message and the running answer are in the panel's polite live log, so a screen reader announces the answer when it arrives. No part of the start screen SHALL move or fade under `prefers-reduced-motion: reduce` (the illustration is still; the cards have no hover motion other than the border colour, which changes at once).

#### Scenario: Keyboard only

- **WHEN** a person on the describe step presses Tab from the pencil button
- **THEN** focus goes to the field, then the source trigger, then the send button, then each idea card in order

#### Scenario: The axe check

- **WHEN** the data step and the describe step are checked with axe in the light and the dark theme
- **THEN** there is no violation
