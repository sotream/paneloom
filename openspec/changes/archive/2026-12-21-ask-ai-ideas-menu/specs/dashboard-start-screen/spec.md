## MODIFIED Requirements

### Requirement: The describe step

While the person has at least one source, the start screen SHALL show the heading "Describe the dashboard you want", the line "Paneloom picks the widgets and shows the query behind every number.", the message field, and under it up to four idea cards ("Idea cards") in two columns (2 × 2, `space-3` (12 px) between them both ways, each card filling its column, so (720 − 12) / 2 wide at full width; one column under 480 px). There SHALL be no "Visible to everyone with access to this dashboard." caption on this screen (nothing is stored before the first request), no "Start with" label and no "This dashboard is saved with your first request." line.

The field SHALL be the `MessageBox` of the design system with the placeholder "Describe the dashboard you want, or type / for ideas", the accessible name of the heading (`aria-labelledby` the heading), the 2000 character limit, Enter to send and Shift+Enter for a new line, the ideas menu and the Ideas button of `chat-panel` ("The ideas menu"), and the send button and its reasons of `chat-panel` "Message box". Inside the field, at the bottom left, SHALL be the source trigger of "The source trigger in the field". The field SHALL have focus when the step is shown (on opening the page, and after a source was added from the data step).

The field SHALL always have a source chosen ("The source of a draft" of `chat-panel`); there is no "Choose a source" state on this screen. On a stored dashboard that never had a turn, the field and its trigger are the same, and choosing another source moves the dashboard as "New dashboard" of `chat-panel` says.

#### Scenario: The describe step

- **WHEN** an editor with the sources "Shop" and "CRM" opens `#/dashboards/new`
- **THEN** the screen shows "Describe the dashboard you want", "Paneloom picks the widgets and shows the query behind every number.", the field with the placeholder "Describe the dashboard you want, or type / for ideas" and a source trigger inside it naming a source, and under it up to four idea cards; there is no "Visible to everyone…" caption and no "Choose a source"

#### Scenario: Focus on opening

- **WHEN** the describe step is shown on opening a draft
- **THEN** focus is in the field

#### Scenario: The ideas button sits with the source trigger

- **WHEN** the describe step is shown
- **THEN** the bottom left of the field holds the source trigger and the ghost `IconButton` "Ideas" (`lightbulb`) of "The Ideas button", and typing "/" in the field opens the menu above it; the keyboard order is the field, the source trigger, "Ideas", Send, then the idea cards
