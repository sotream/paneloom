## ADDED Requirements

### Requirement: The plot gives room to the notes

A `LineChart`'s plot SHALL take the height the body leaves under the notes block (8 px, the first note 28 px, each next 20 px: the stacked-note geometry of the notes' own change, not redefined here), drawn by the rules of "LineChart plot, axes and lines" for that height, never cut or scaled. With no note it takes the whole body. It SHALL be at least 96 px high; below that, the notes collapse as in "The notes collapse into one line".

#### Scenario: Two notes at 6 × 4

- **WHEN** a `LineChart` 6 × 4 (body 252 px) has two notes
- **THEN** the notes block is 56 px and the chart is 196 px high, and with one note the chart is 216 px high

#### Scenario: Two notes at 4 × 3

- **WHEN** a `LineChart` 4 × 3 (body 164 px) has two notes
- **THEN** the chart is 108 px high, in the 2-tick form, and the two notes are visible whole

#### Scenario: Not enough room

- **WHEN** a `LineChart` 4 × 3 in `low_confidence` (body 120 px) has two notes
- **THEN** the notes are one 28 px line, the chart is 84 px high, its tooltip lists both notes, and nothing is cut

#### Scenario: Taller

- **WHEN** that widget is dragged to 4 × 4 (body 208 px with the footer)
- **THEN** the two notes are shown on their own lines again and the chart is 152 px high

### Requirement: The notes collapse into one line

Under the minimum room (96 px for a `LineChart`, 64 px for a `DataTable` scroll area, 2 rows for a `BarChart`), two or more notes SHALL collapse into one 28 px `DataNote`: joined with " · ", cut at the end, focusable, with a `Tooltip` listing each note on its own line. Every note stays in the page for assistive technology. If one line still leaves less than the minimum, the chart or table takes what is left.

#### Scenario: Collapse and tooltip

- **WHEN** a collapsed line is focused with the keyboard
- **THEN** a tooltip lists each note on its own line, and Esc closes it

#### Scenario: One note never collapses

- **WHEN** a widget has one note
- **THEN** the note is a plain 28 px `DataNote` whatever the room
