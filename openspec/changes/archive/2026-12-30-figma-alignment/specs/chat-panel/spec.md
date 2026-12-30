## ADDED Requirements

### Requirement: Show rows says how yes/no values are shown

For a CSV whose shown rows hold a boolean, the note under the `Show rows` table SHALL end “Values as in the file; yes/no values are shown as true/false.”. Without one it SHALL stay “Values as in the file.”.

#### Scenario: A yes/no column

- **WHEN** the rows of a CSV hold `false`
- **THEN** the note says that yes/no values are shown as true/false

### Requirement: The source menu's size and type

The menu of the source trigger SHALL be 307 px wide (less in a narrower window), its rows 48 px with the name in `body` and the meta in `label`, and its search field and actions in `body`, in place of the 280 px of the `SelectMenu` (Figma 673:27148).

#### Scenario: Source menu

- **WHEN** an admin opens the source menu on the start screen
- **THEN** it is 307 px wide and a source row with a one-line name is 48 px high
