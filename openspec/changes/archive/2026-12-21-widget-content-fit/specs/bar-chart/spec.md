## ADDED Requirements

### Requirement: Bars count after the notes

`BAR_NOTE_HEIGHT` of "Bars that fit" SHALL be the height of the whole notes block (8 px, the first note 28 px, each next 20 px: the geometry of the notes' own change, not redefined here), and `visibleBarCount` SHALL cut the categories to the rows that fit above it. Rows never reach into the notes or the padding. When fewer than 2 rows (56 px) would be left, the notes collapse as in "The notes collapse into one line" before any row is dropped.

#### Scenario: Two notes at 6 × 4

- **WHEN** a `BarChart` 6 × 4 (body 336 − 86 = 250 px) has 12 categories and two data notes
- **THEN** the data notes block is 56 px, the bars box is 250 − 56 = 194 px, the fold note "Top 5 of 12 categories" takes 36 px of it, `visibleBarCount` fits floor((194 − 36) / 28) = 5 rows (140 px), and both data notes are whole under the bars box

#### Scenario: Not enough room

- **WHEN** a `BarChart` 4 × 3 in `low_confidence` (body 248 − 86 − 44 = 118 px, one-line footer hint) has 12 categories and three data notes
- **THEN** the notes are one 28 px line with a tooltip that lists the three; 118 − 36 = 82 px are left for the bars box, the fold note takes 36 of them, and floor((82 − 36) / 28) = 1 row is drawn (below the minimum of 2 rows, so the chart takes what is left); with a two-line footer hint (body 102) the bars box is 66 px and floor((66 − 36) / 28) = 1 row

### Requirement: The fold note keeps its own room

The fold note "Top N of M categories" is not one of the data notes: it SHALL keep its own room of 36 px (8 px and 28 px) under the bars, inside the bars box, which is the body less the data notes block. The rows are floor((bars box − 36) / 28).

#### Scenario: Rows with a fold note

- **WHEN** the bars box is 194 px and the categories are cut
- **THEN** floor((194 − 36) / 28) = 5 rows are drawn
