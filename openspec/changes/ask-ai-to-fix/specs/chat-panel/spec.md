## ADDED Requirements

### Requirement: A request put in the field from a widget

When a widget's "Ask AI to fix" is pressed (`canvas`), the panel SHALL put the request in the message field and move focus to it with the caret at the end, and SHALL NOT send it, so the person can name the column before sending. When the panel is collapsed it SHALL open first (the sheet when the window is narrow). When the field already has text, that text SHALL stay as it is and the request SHALL NOT replace it. The widget becomes the scope (the chip) as after a click on its body, and any earlier scope is replaced.

#### Scenario: Empty field

- **WHEN** the button is pressed and the field is empty
- **THEN** the field holds the request, focus is in it, and no message is sent

#### Scenario: A field with text

- **GIVEN** the field holds "Show it as a bar chart"
- **WHEN** the button is pressed on a broken widget
- **THEN** the field still holds "Show it as a bar chart", the widget is the scope, and the panel is open with focus in the field

#### Scenario: Another scope

- **GIVEN** another widget is the scope
- **WHEN** the button is pressed on a broken widget
- **THEN** the chip names the broken widget
