## ADDED Requirements

### Requirement: The table body scrolls, the notes stay

A `DataTable` in a widget SHALL give its scroll area the height the body leaves under the notes block (8 px, the first note 28 px, each next 20 px: the geometry of the notes' own change, not redefined here). The notes are outside the scroll and stay visible and whole while the person scrolls. The scroll area SHALL be at least 64 px (the sticky header and one row); below that, the notes collapse as in "The notes collapse into one line". The table never makes its widget taller.

#### Scenario: Two notes and a long table

- **WHEN** a `DataTable` 12 × 5 (body 424 − 86 = 338 px) has 40 rows, its own note "40 rows" and one data note
- **THEN** the scroll area is 282 px high (338 − 56), every row and the sticky header are in it and scroll, there is no "Show all", and both notes stay visible and whole below it at every scroll position

#### Scenario: Three notes in a small table

- **WHEN** a `DataTable` 6 × 3 in `low_confidence` (body 248 − 86 − 44 = 118 px, one-line footer hint) has three notes (76 px, the table's own and two data notes), which leaves 42 px, below 64
- **THEN** the notes are one 28 px line (36 px with its gap) with a tooltip that lists the three, the scroll area is 82 px high (118 − 36), and the widget is still 248 px high; with a two-line footer hint (body 102) the scroll area is 66 px

#### Scenario: Taller

- **WHEN** that widget is made 6 × 5
- **THEN** the three notes are shown separately again and the scroll area grows (body 338 − 44 = 294; 294 − 76 = 218 px)

### Requirement: A canvas table always scrolls

A `DataTable` in a widget SHALL render every row in one scroll area under a sticky header. It SHALL NOT cut the rows to those that fit and SHALL NOT offer "Show all" or "Show fewer". The table's own note ("<n> rows") is one of the notes of the block, stacked with the data notes.

#### Scenario: Forty rows

- **WHEN** a canvas table has 40 rows
- **THEN** all 40 are in the scroll area and there is no "Show all"
