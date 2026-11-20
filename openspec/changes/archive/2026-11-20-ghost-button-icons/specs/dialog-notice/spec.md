## MODIFIED Requirements

### Requirement: Footer

`DialogFooter` SHALL be a row, `space-2` apart, `space-1` of extra padding above it (20 px above the buttons), right-aligned, holding the buttons in this order: Cancel (`secondary`) first and the main action last (`primary`, or `danger` for the confirm button of a `danger` dialog). `connect` MAY give a `start` slot: a ghost `Button` with the `plug-zap` icon (`PlugZapIcon`) at the left end with the free space between it and the other buttons (the place of "Test connection"); the other buttons stay at the right. `token` SHALL have the primary button only (no Cancel). A dialog SHALL show at most one `primary` or `danger` button. The buttons are `Button` of size `m` (32 px). A confirm button SHALL be disabled only while its request is in flight or while the dialog waits for something it needs, never because a field is empty.

#### Scenario: Order and side

- **WHEN** a `danger` dialog with "Cancel" and "Delete dashboard" is rendered
- **THEN** both buttons are at the right end of the footer, "Cancel" before "Delete dashboard" in the DOM and on screen, `space-2` apart, and "Delete dashboard" is the `danger` variant

#### Scenario: The left slot

- **WHEN** a `connect` footer has `start` "Test connection" (ghost), "Cancel" and "Connect"
- **THEN** "Test connection" is at the left end and "Cancel" then "Connect" at the right end

#### Scenario: The token footer

- **WHEN** a `token` dialog is rendered
- **THEN** its footer has one button, "Done", `primary`, at the right end

#### Scenario: Test connection has a plug-zap icon

- **WHEN** a `connect` footer has `start` "Test connection"
- **THEN** the button is ghost and its children are `PlugZapIcon` and "Test connection"
