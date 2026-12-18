## MODIFIED Requirements

### Requirement: A table that scrolls shows that it does

A `DataTable` with `scrollLabel` SHALL draw its rows in a `ScrollArea` that is a focusable region named by `scrollLabel` with the sticky header, so the scroll is visible in a fixed-height widget. The note SHALL read `summary` and SHALL NOT change while the person scrolls, resizes or reaches the end: it describes the data, not the rows in view. The `moreSummary` prop SHALL NOT exist. The hidden-columns suffix is kept.

#### Scenario: A note that is true

- **WHEN** a table of 13 rows shows 6 of them, with `summary` "13 rows", and the person scrolls to the last row
- **THEN** the note reads "13 rows" before, during and after the scroll

#### Scenario: A table that fits

- **WHEN** all rows are in view
- **THEN** the note reads `summary`, and there is no scrollbar and no fade

#### Scenario: The cue is the table

- **WHEN** rows follow below the ones in view
- **THEN** the scrollbar and the fade over the last row show it, and the note does not
