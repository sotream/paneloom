## MODIFIED Requirements

### Requirement: Bars that fit

The design system SHALL export `BAR_ROW_HEIGHT` (28), `BAR_NOTE_HEIGHT` (36: the note's 8 px gap above and its 28 px, the height of one note) and `visibleBarCount(bodyHeight, total, notes = 1)` in `bars.ts`, a pure function. The room of the notes is `8 + noteStackHeight(notes)` (`data-note`: 36 for one note, 56 for two, 76 for three; `BAR_NOTE_HEIGHT` stays 36 and is the value for `notes` 1). It SHALL return `total` when `total × 28 ≤ bodyHeight` (every category fits and no note is needed); otherwise `floor((bodyHeight − room) / 28)`, the rows that fit above the notes, the `other` row included. It SHALL never return below 0 or above `total`, and SHALL return 0 for a height that is not a finite number. A row SHALL never reach into the widget's padding: the widget padding is a guaranteed minimum that no content enters. The caller SHALL pass the number of notes the widget shows.

#### Scenario: Everything fits

- **WHEN** `visibleBarCount(252, 9)` and `visibleBarCount(250, 8)` are called
- **THEN** they return 9 and 8

#### Scenario: A note is needed

- **WHEN** `visibleBarCount(252, 12)`, `visibleBarCount(250, 12)`, `visibleBarCount(250, 9)` and `visibleBarCount(162, 6)` are called
- **THEN** each of the first three returns 7 and the last returns 4

#### Scenario: Two notes

- **WHEN** `visibleBarCount(252, 12, 2)`, `visibleBarCount(250, 12, 2)`, `visibleBarCount(252, 12, 3)` and `visibleBarCount(162, 6, 2)` are called
- **THEN** they return 7, 6, 6 and 3 (room 56: `floor(196 / 28)` = 7, `floor(194 / 28)` = 6; room 76: `floor(176 / 28)` = 6; `floor(106 / 28)` = 3)

#### Scenario: Nothing usable

- **WHEN** `visibleBarCount(30, 5)`, `visibleBarCount(-10, 5)` and `visibleBarCount(Number.NaN, 5)` are called
- **THEN** each returns 0
