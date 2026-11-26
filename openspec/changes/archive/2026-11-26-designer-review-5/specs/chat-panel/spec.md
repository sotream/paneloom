## MODIFIED Requirements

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
