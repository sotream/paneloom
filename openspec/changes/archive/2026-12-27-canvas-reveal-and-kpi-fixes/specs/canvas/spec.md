## ADDED Requirements

### Requirement: The canvas scrolls to what an answer changed

After a chat answer that added or changed widgets, the canvas SHALL scroll to the topmost of them other than a `Filter` (to the filter bar when only filters changed), no further than it takes, below the top bar. Removed widgets, undo and restoring a version SHALL NOT scroll. With reduced motion it SHALL jump.

#### Scenario: A new widget below the screen

- **WHEN** an answer adds a widget below the visible part of the dashboard
- **THEN** the canvas scrolls smoothly until the whole widget is in view

#### Scenario: Several widgets

- **WHEN** an answer changes two widgets and adds one at the bottom
- **THEN** the canvas scrolls to the topmost of the three, and all three are washed

#### Scenario: Reduced motion

- **GIVEN** reduced motion is on
- **WHEN** an answer adds a widget below the screen
- **THEN** the canvas jumps to it with no smooth scroll

### Requirement: The scroll after an answer does not take over

The canvas SHALL NOT scroll when the widget is already wholly in view, or when the person scrolled the page between sending the message and the answer. The scroll SHALL NOT select a widget, open the inspector or move the focus.

#### Scenario: Already in view

- **WHEN** an answer changes a widget that is wholly visible
- **THEN** the page does not scroll

#### Scenario: The person scrolled while the AI worked

- **GIVEN** the person scrolled the dashboard after sending the message
- **WHEN** the answer adds a widget below the screen
- **THEN** the page does not scroll

#### Scenario: Focus stays

- **WHEN** the canvas scrolls after an answer sent from the message field
- **THEN** the focus is still in the message field, no widget is selected and no scope chip appears
