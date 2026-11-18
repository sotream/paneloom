## MODIFIED Requirements

### Requirement: The conversation

The person's messages SHALL sit on the right on `surface-sunken`. An AI answer SHALL show its steps (a pulsing dot, then a check), a summary of the changes and Undo. Hovering a summary row SHALL highlight that widget on the canvas. The text of a message (the person's and the AI's) SHALL be in `body` (13/20). The steps of an answer SHALL be in `label` (12/16). The log SHALL have 16 px of padding on every side (`space-4`). A summary row SHALL have 6 px of padding above and below and 10 px at the sides (the designer's measures, with no token), and its action word SHALL stay in `text-muted`. A new message SHALL appear with a fade plus a 4 px rise (`base`, `enter`); under reduced motion only the fade stays, at `fast`.

#### Scenario: Hovering a summary row

- **WHEN** the person hovers the row "Sales by category" in an answer's summary
- **THEN** that widget is highlighted on the canvas, and the highlight ends when the pointer leaves

#### Scenario: Text sizes

- **WHEN** the panel shows a message, an answer with its steps and a summary
- **THEN** the message text is 13 px with a 20 px line, a step is 12 px with a 16 px line, the log has 16 px of padding on all four sides, a summary row has `padding: 6px 10px`, and its action word is `text-muted`

#### Scenario: A clarifying question

- **WHEN** the model asks "There is no "region" column. Which one did you mean?" with the options city and channel
- **THEN** the panel shows two buttons, and choosing one posts it to the history as a normal message
