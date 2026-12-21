## ADDED Requirements

### Requirement: Bars count after the notes

`BAR_NOTE_HEIGHT` of "Bars that fit" SHALL be the height of the whole notes block (8 px, the first note 28 px, each next 20 px: the geometry of the notes' own change, not redefined here), and `visibleBarCount` SHALL cut the categories to the rows that fit above it. Rows never reach into the notes or the padding. When fewer than 2 rows (56 px) would be left, the notes collapse as in "The notes collapse into one line" before any row is dropped.

#### Scenario: Two notes at 6 × 4

- **WHEN** a `BarChart` 6 × 4 (body 252 px) has 12 categories and two notes
- **THEN** the notes block is 56 px, `visibleBarCount` fits 7 rows (196 px), and both notes are whole under them

#### Scenario: Not enough room

- **WHEN** a `BarChart` 4 × 3 in `low_confidence` (body 120 px) has 12 categories and three notes
- **THEN** the notes are one 28 px line with a tooltip that lists the three, and 3 rows are drawn (84 px above the 36 px line)
