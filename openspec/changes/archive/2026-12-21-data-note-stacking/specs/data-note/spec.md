## ADDED Requirements

### Requirement: Stacked notes form one block

Notes under one widget SHALL be one block: the first note is 28 px high as above, with its 16 px text spanning 6–22 px; each next note adds 20 px, so its text starts 4 px under the previous text (26–42 px for the second, 46–62 px for the third); the block ends 6 px under the last text. A single note SHALL look as it does today and no divider SHALL be drawn between notes.

#### Scenario: Two notes

- **WHEN** a `LineChart` has the partial-bucket note and the missing-values note
- **THEN** the block is 48 px high and the two texts, 16 px high each, are 4 px apart (6–22 px and 26–42 px)

#### Scenario: One note

- **WHEN** a widget has one note
- **THEN** the block is 28 px high and its text spans 6–22 px

#### Scenario: No divider

- **WHEN** a widget has two notes
- **THEN** there is no border, rule or extra element between them, and each note still truncates on one line

### Requirement: The height of a note block

`@paneloom/design-system` SHALL export `NOTE_STEP` (20) and `noteStackHeight(count)`, a pure function: 0 for a `count` below 1 or not a finite integer, else `28 + 20 × (count − 1)`. The `space-2` gap between the widget's content and the block SHALL NOT change.

#### Scenario: Heights

- **WHEN** `noteStackHeight` is called with 0, 1, 2, 3, -1, 1.5 and `NaN`
- **THEN** it returns 0, 28, 48, 68, 0, 0 and 0
