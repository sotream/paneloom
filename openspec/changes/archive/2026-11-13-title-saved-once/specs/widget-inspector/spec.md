## ADDED Requirements

### Requirement: A title change is saved once

The title field of the Edit tab's Settings SHALL save a changed title once. While a save of the title is in flight, a further commit of the field (the Enter key or the loss of focus, which the busy field causes by becoming disabled) SHALL do nothing; it SHALL be released when the save settles, and a failed save SHALL still restore the field to the widget's title. A commit of an unchanged title SHALL save nothing, and an invalid title SHALL show its error and save nothing, as before.

#### Scenario: Enter and then blur

- **WHEN** the person changes the title, presses Enter, and the field loses focus before the save has finished
- **THEN** exactly one save is sent, and the dashboard has one new version and one History entry for it

#### Scenario: A failed save

- **WHEN** the save of the title fails
- **THEN** the field shows the widget's title again, and a later change can be saved
