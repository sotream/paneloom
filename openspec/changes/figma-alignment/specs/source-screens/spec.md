## ADDED Requirements

### Requirement: A pattern-hidden reason is in the samples cell

While a source has a column hidden by the built-in pattern, View data SHALL show the "Sample values" column with samples on or off, and that row's cell SHALL hold the reason on one line with an ellipsis and the full text in its tooltip, in place of the tooltip on the switch.

#### Scenario: Samples off

- **WHEN** a source has a `card_type` column and samples are off
- **THEN** its "Sample values" cell shows the reason on one line

### Requirement: A just-added source card

The card of the source just added on this visit SHALL leave out " · Not used yet". On every source card "Create dashboard" SHALL follow the meta by `space-4`, in place of being held at the bottom of the card.

#### Scenario: After an upload

- **WHEN** a person adds a CSV
- **THEN** its card reads "Uploaded just now"

### Requirement: Replace confirm texts

In the confirm dialog of "Replace file" the file name SHALL be in `body-strong`, and the last line SHALL read "The current data will be deleted. This can’t be undone." with a curly apostrophe.

#### Scenario: The dialog

- **WHEN** a preview is shown
- **THEN** the file name is `body-strong` and the last line has ’

### Requirement: The replacement result comes first

The result of a replacement SHALL be the first item of the Sources toolbar row, before "Add source" and the count, centred with them, and on its own line above them below 640 px (Figma 861:10823).

#### Scenario: A broken widget

- **WHEN** a replacement stops a widget
- **THEN** the warning is left of "Add source"
