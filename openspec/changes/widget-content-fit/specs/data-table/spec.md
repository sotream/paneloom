## ADDED Requirements

### Requirement: The table body scrolls, the notes stay

A `DataTable` in a widget SHALL give its scroll area the height the body leaves under the notes block (8 px, the first note 28 px, each next 20 px: the geometry of the notes' own change, not redefined here). The notes are outside the scroll and stay visible and whole while the person scrolls. The scroll area SHALL be at least 64 px (the sticky header and one row); below that, the notes collapse as in "The notes collapse into one line". The table never makes its widget taller.

#### Scenario: Two notes and a long table

- **WHEN** a `DataTable` 12 × 5 (body 340 px) has 40 rows and two notes
- **THEN** the scroll area is 284 px high, the sticky header and rows scroll inside it, and both notes stay visible and whole below it at every scroll position

#### Scenario: Three notes in a small table

- **WHEN** a `DataTable` 6 × 3 in `low_confidence` (body 120 px) has three notes (76 px)
- **THEN** the notes are one 28 px line with a tooltip that lists the three, the scroll area is 84 px high (the header and two rows), and the widget is still 248 px high

#### Scenario: Taller

- **WHEN** that widget is made 6 × 5
- **THEN** the three notes are shown separately again and the scroll area grows
