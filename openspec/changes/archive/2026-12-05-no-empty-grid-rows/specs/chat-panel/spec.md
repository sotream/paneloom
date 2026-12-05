## MODIFIED Requirements

### Requirement: One conversation builds and edits

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today, with every empty row closed. A removal SHALL happen only when the person applies the proposal. When a removal is applied, the version it stores SHALL have every empty row closed, the ones the removal empties and the ones that were already empty before: a row index that no remaining widget covers (`row` to `row + h - 1`) SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`, keeping its `col`, `w`, `h` and the order of the widgets. A `Filter` that goes with the removal because all its targets were removed counts as removed; a `Filter` that stays with fewer targets moves nothing. A space beside a remaining widget SHALL stay as it is. The closed `layout` SHALL be stored in the version (not only drawn), so the canvas, the export and a share agree. The rule SHALL be one pure function of the widgets after the removal. The same rule closes every empty row of a change a message stores: a version saved from a model answer is stored closed (see `generation-api` "A version saved from a model answer has no empty row"). Undo SHALL return the version before, with its layouts unchanged.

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
- **THEN** rows 4 and 5 close as well as the two rows of the table, the widgets below move up by four, and Undo brings the old layout back

#### Scenario: A removal that empties no row

- **WHEN** a KPI beside another KPI in the same row is removed
- **THEN** no widget moves and the other KPI keeps its place

#### Scenario: Undo after a removal

- **GIVEN** a removal that closed two rows
- **WHEN** the person chooses Undo
- **THEN** the dashboard returns to the version before, with every widget at the `row` it had there

#### Scenario: A change that leaves a gap

- **WHEN** the model's change replaces a chart and its answer leaves rows 2 and 3 empty with a table at row 4
- **THEN** the stored version has the table at row 2 and the panel shows the stored dashboard

#### Scenario: A change closes an old gap

- **GIVEN** the stored dashboard has an empty row 5
- **WHEN** a message stores a change to a widget in row 0
- **THEN** the widgets below row 5 are stored one row up and Undo returns the version before with the gap

