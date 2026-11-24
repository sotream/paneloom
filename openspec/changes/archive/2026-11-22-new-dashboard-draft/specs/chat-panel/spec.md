## MODIFIED Requirements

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

## ADDED Requirements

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
