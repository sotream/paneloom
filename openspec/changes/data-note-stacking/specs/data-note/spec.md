## ADDED Requirements

### Requirement: Stacked notes form one block

`@paneloom/design-system` SHALL export `NOTE_STEP` (20: a 16 px text line and `space-1`) and `noteStackHeight(count)`, a pure function that returns 0 for a `count` that is 0, negative or not a finite integer, `28` for 1, and `28 + 20 × (count − 1)` otherwise (48 for 2, 68 for 3). Notes under one widget SHALL be drawn as one block of that height: the first note is 28 px high as above with its 16 px text centred (the text spans 6–22 px of the block), each next note adds 20 px, so its text starts 4 px (`space-1`) under the previous text (26–42 px for the second, 46–62 px for the third), and the block ends 6 px under the last text. The 8 px gap between the widget's content and the block (`space-2`) and the block's own padding SHALL NOT change. A single note SHALL look as it does today. No divider line SHALL be drawn between the notes. Each note SHALL still be its own `DataNote`, with its own action where it has one, and SHALL truncate on one line.

#### Scenario: One note

- **WHEN** a widget has one note
- **THEN** the block is 28 px high and its text spans 6–22 px; `noteStackHeight(1)` is 28

#### Scenario: Two notes

- **WHEN** a `LineChart` has the partial-bucket note and the missing-values note
- **THEN** the block is 48 px high, the two texts are 16 px high each with 4 px between them (6–22 px and 26–42 px), and `noteStackHeight(2)` is 48

#### Scenario: Three notes

- **WHEN** `noteStackHeight` is called with 0, 1, 2, 3, -1, 1.5 and `NaN`
- **THEN** it returns 0, 28, 48, 68, 0, 0 and 0

#### Scenario: No divider

- **WHEN** a widget has two notes
- **THEN** there is no border, rule or extra element between them
