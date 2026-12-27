## ADDED Requirements

### Requirement: The wash waits until its widget is in view

The wash of "Highlight of a changed widget" SHALL start once the widget shows its data and is in view: at least half of it visible, and not under the Ask AI sheet of a narrow window. A widget that is out of view SHALL keep its wash for when it comes into view, and play it once.

#### Scenario: Below the screen

- **WHEN** a changed widget has its data but is below the screen
- **THEN** it has no wash, and the wash plays when the widget comes into view

#### Scenario: Under the sheet

- **GIVEN** a narrow window with Ask AI open as a sheet
- **WHEN** an answer adds a widget, and the person then closes the sheet
- **THEN** the wash plays after the sheet is closed
