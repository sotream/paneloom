## ADDED Requirements

### Requirement: Assistant panel

A dashboard page SHALL have an "Assistant" panel on the right with a message box and the conversation of that dashboard. It SHALL replace the Build form and the inspector's AI field. The conversation SHALL be kept with the dashboard and be the same for everyone who can open it.

#### Scenario: A reload

- **WHEN** a person sends two messages and reloads the page
- **THEN** the panel shows both messages and the answers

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

New dashboard SHALL open an empty dashboard on a source chosen in the panel, with the message box focused. The source SHALL NOT change after the first version.

#### Scenario: Choosing a source

- **WHEN** an editor opens `#/dashboards/new`
- **THEN** the panel shows a source select and the message box, and the canvas says what to do next

### Requirement: Selected-widget scope

When a widget is selected the panel SHALL show "Changing: <title>" with a control that clears it, and a message SHALL then change only that widget, with its pinned fields restored. With no widget selected a message MAY add, replace or propose removing any widgets, and a pinned field SHALL still not change.

#### Scenario: Scoped message

- **WHEN** a KPI card is selected and the person writes "Use the average"
- **THEN** only that card changes and the panel lists any pinned paths that were put back

#### Scenario: Clearing the scope

- **WHEN** the person clears the scope chip
- **THEN** the next message is not limited to a widget

### Requirement: Collapse

The panel SHALL collapse to a 48 px strip with a button named "Open assistant" that has `aria-expanded="false"`, and show a dot when an answer arrived while collapsed. The choice SHALL be remembered in the browser and the page SHALL work when storage is blocked.

#### Scenario: Collapsed

- **WHEN** the person collapses the panel
- **THEN** the canvas takes the freed width and the strip is 48 px wide

### Requirement: Inspector overlay

When the panel and the inspector are both open and the canvas would be under 960 px wide, the inspector SHALL overlay the canvas, floating and not modal, and the canvas width SHALL NOT shrink for it. Otherwise it sits beside the canvas.

#### Scenario: A narrow desktop

- **WHEN** the window is 1280 px wide with the panel open and the person opens the inspector
- **THEN** the inspector floats over the canvas and the canvas keeps its width

### Requirement: Accessibility of the panel

The panel SHALL be a `complementary` region named "Assistant"; the conversation SHALL be a polite live log; the message box SHALL have a label; Enter SHALL send and Shift+Enter add a line.

#### Scenario: A new answer

- **WHEN** an answer arrives
- **THEN** a screen reader announces it without moving focus

### Requirement: A stale conversation

A message sent from an older version of the dashboard SHALL answer `409` `version_changed` and change nothing; the panel SHALL offer to send it again on the new version.

#### Scenario: Two people

- **WHEN** a second person's change was stored after the panel loaded and the first sends a message
- **THEN** the panel says the dashboard changed and offers Send again
