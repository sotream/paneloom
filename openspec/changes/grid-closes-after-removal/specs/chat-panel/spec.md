## MODIFIED Requirements

### Requirement: One conversation builds and edits

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today. A removal SHALL happen only when the person applies the proposal. When a removal is applied, the version it stores SHALL have the rows it empties closed: a row index that a removed widget covered (`row` to `row + h - 1`) and that no remaining widget covers SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`, keeping its `col`, `w`, `h` and the order of the widgets. A `Filter` that goes with the removal because all its targets were removed counts as removed; a `Filter` that stays with fewer targets moves nothing. A row index that was already empty before the removal, and a space beside a remaining widget, SHALL stay as it is. The closed `layout` SHALL be stored in the version (not only drawn), so the canvas, the export and a share agree. The rule SHALL be one pure function of the widgets before and after, shared with `canvas` "The grid closes the rows a filter leaves". Undo SHALL return the version before, with its layouts unchanged.

#### Scenario: The first message

- **WHEN** a new empty dashboard gets the message "Monthly revenue by plan"
- **THEN** the model's widgets are added, a version is stored and the changed widgets are highlighted

#### Scenario: A removal

- **WHEN** the model proposes removing two widgets
- **THEN** the panel lists them with Apply, and nothing is removed until the person applies

#### Scenario: A turn is undone

- **WHEN** the person chooses Undo on a turn that changed widgets
- **THEN** the dashboard returns to the version before that turn

#### Scenario: A table and the only Filter removed

- **GIVEN** a Filter at row 0 (h 1) alone in its row, four KPI cards at row 1, charts at rows 2 to 5 and a table at rows 6 to 9
- **WHEN** the person applies the removal of the table and the Filter
- **THEN** the stored version has the KPI cards at row 0 and the charts at rows 1 to 4, in the same columns, the filter bar is gone and no empty band is drawn above the KPI cards

#### Scenario: A widget removed from the middle

- **WHEN** a chart that alone occupies rows 2 and 3 is removed and a table starts at row 4
- **THEN** the table is stored at row 2 and its `col`, `w` and `h` are unchanged

#### Scenario: A gap that was there before a removal

- **GIVEN** rows 4 and 5 hold no widget and a table at rows 8 to 9 is removed
- **WHEN** the removal is applied
- **THEN** rows 4 and 5 stay empty and only the two rows of the table are closed

#### Scenario: A removal that empties no row

- **WHEN** a KPI beside another KPI in the same row is removed
- **THEN** no widget moves and the other KPI keeps its place

#### Scenario: Undo after a removal

- **GIVEN** a removal that closed two rows
- **WHEN** the person chooses Undo
- **THEN** the dashboard returns to the version before, with every widget at the `row` it had there
