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

The person's messages SHALL sit on the right on `surface-sunken`. An AI answer SHALL show its steps (a pulsing dot, then a check), a summary of the changes and Undo. Hovering a summary row SHALL highlight that widget on the canvas. A new message SHALL appear with a fade plus a 4 px rise (`base`, `enter`); under reduced motion only the fade stays, at `fast`.

#### Scenario: Hovering a summary row

- **WHEN** the person hovers the row "Sales by category" in an answer's summary
- **THEN** that widget is highlighted on the canvas, and the highlight ends when the pointer leaves

#### Scenario: A clarifying question

- **WHEN** the model asks "There is no "region" column. Which one did you mean?" with the options city and channel
- **THEN** the panel shows two buttons, and choosing one posts it to the history as a normal message

### Requirement: Message box

The box SHALL grow to 8 lines (160 px), then scroll. It SHALL have an arrow send button inside the field and show the source under it.

#### Scenario: A long message

- **WHEN** the person types ten lines
- **THEN** the box is 160 px high and scrolls, and the send button stays inside the field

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

New dashboard SHALL open an empty dashboard on a source chosen in the panel, with the message box focused and suggestions based on the source's columns. The source SHALL NOT change after the first version. An empty dashboard MAY be saved without a message; it SHALL be listed and can be deleted.

#### Scenario: Choosing a source

- **WHEN** an editor opens `#/dashboards/new`
- **THEN** the panel shows a source select and the message box, and the canvas says what to do next

#### Scenario: Suggestions

- **WHEN** a source is chosen
- **THEN** the panel offers suggestions built from that source's columns

#### Scenario: Leaving empty

- **WHEN** the person leaves a new dashboard without a message
- **THEN** the empty dashboard is listed and can be deleted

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

The inspector SHALL be on the right of the canvas and SHALL NOT have a Refine field; the widget's History SHALL stay. When the panel and the inspector are both open and the canvas would be under 960 px wide, the inspector SHALL overlay the canvas with `shadow-popover`, floating and not modal, and the canvas width SHALL NOT shrink for it. Otherwise it sits beside the canvas.

#### Scenario: A narrow desktop

- **WHEN** the window is 1280 px wide with the panel open and the person opens the inspector
- **THEN** the inspector floats over the canvas and the canvas keeps its width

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
