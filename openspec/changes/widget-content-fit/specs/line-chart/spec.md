## ADDED Requirements

### Requirement: The plot gives room to the notes

A `LineChart`'s plot SHALL take the height the body leaves under the notes block (8 px, the first note 28 px, each next 20 px: the stacked-note geometry of the notes' own change, not redefined here), drawn by the rules of "LineChart plot, axes and lines" for that height, never cut or scaled. With no note it takes the whole body. It SHALL be at least 96 px high; below that, the notes collapse as in "The notes collapse into one line".

#### Scenario: Two notes at 6 × 4

- **WHEN** a `LineChart` 6 × 4 (body 336 − 86 = 250 px) has two notes
- **THEN** the notes block is 56 px and the chart is 194 px high (250 − 56), and with one note (36 px) the chart is 214 px high

#### Scenario: Two notes at 4 × 3

- **WHEN** a `LineChart` 4 × 3 (body 248 − 86 = 162 px) has two notes
- **THEN** the chart is 106 px high (162 − 56), in the 2-tick form, and the two notes are visible whole

#### Scenario: Not enough room, one-line footer hint

- **WHEN** a `LineChart` 4 × 3 in `low_confidence` (body 162 − 44 = 118 px, the footer hint on one line) has two notes
- **THEN** the notes are one 28 px line (36 px with its gap), the chart is 82 px high (118 − 36; this is the one-line case, 84 − 2), its tooltip lists both notes, and nothing is cut

#### Scenario: Not enough room, two-line footer hint

- **WHEN** the footer hint of that widget wraps to two lines (footer 68 px, body 102 px)
- **THEN** the chart takes what is left, 66 px (102 − 36), below the minimum, and nothing is cut

#### Scenario: Taller

- **WHEN** that widget is dragged to 4 × 4 (body 250 − 44 = 206 px with the footer)
- **THEN** the two notes are shown on their own lines again and the chart is 150 px high (206 − 56)

### Requirement: The notes collapse into one line

Under the minimum room (96 px for a `LineChart`, 64 px for a `DataTable` scroll area, 2 rows for a `BarChart`), two or more notes SHALL collapse into one 28 px `DataNote`: joined with " · ", cut at the end, focusable, with a `Tooltip` listing each note on its own line. Every note stays in the page for assistive technology. If one line still leaves less than the minimum, the chart or table takes what is left.

#### Scenario: Collapse and tooltip

- **WHEN** a collapsed line is focused with the keyboard
- **THEN** a tooltip lists each note on its own line, and Esc closes it

#### Scenario: One note never collapses

- **WHEN** a widget has one note
- **THEN** the note is a plain 28 px `DataNote` whatever the room

### Requirement: The footer hint is not truncated

The footer hint of `low_confidence` SHALL NOT be truncated. The numbers of this change assume a one-line hint (52 px footer); when it wraps to two lines on a narrow widget (68 px footer) the plot or the table takes what is left under it, which may be below the minimum.

#### Scenario: A two-line hint

- **WHEN** the hint of a 4 × 3 chart with two notes wraps to two lines
- **THEN** the chart is 66 px high
