## MODIFIED Requirements

### Requirement: Inspector overlay

The inspector SHALL be on the right of the canvas and SHALL NOT have a Refine field; the widget's History SHALL stay. The inspector SHALL sit beside the canvas (the canvas shrinks by 400 and its rows are drawn again for the canvas width, `widget-inspector` "Grid by canvas width") while the canvas keeps at least 600 px with it: the window width, minus the Ask AI panel (340 px open, 48 px collapsed, nothing under 1024 px), up to the page's 1400 px maximum, minus the page's 48 px of padding, minus the inspector's 400 px, is 600 or more, which is a window of 1388 px with the panel open and 1096 px with it collapsed. Narrower, and from 640 px, the inspector SHALL overlay the canvas with `shadow-popover`, floating and not modal, and the canvas width SHALL NOT shrink for it. When the inspector sits beside the canvas and the rows have settled after it opened, the selected widget SHALL be scrolled into view (`block: "nearest"`, no more than it takes). The Ask AI panel SHALL NOT collapse by itself when the inspector opens.

#### Scenario: A narrow desktop

- **WHEN** the window is 1280 px wide with the panel open and the person opens the inspector
- **THEN** the inspector floats over the canvas and the canvas keeps its width (1280 - 340 - 48 - 400 is 492, under 600)

#### Scenario: A desktop that has the room

- **WHEN** the window is 1440 px wide with the panel open and the person opens the inspector
- **THEN** the inspector sits beside the canvas, which is 652 px wide, a row of four KPI cards is drawn in two lines of two, and the panel stays open

#### Scenario: The edge

- **WHEN** the person opens the inspector at the edge widths
- **THEN** at 1388 px with the panel open, and at 1096 px with it collapsed, the inspector sits beside the canvas; one pixel less and it floats

#### Scenario: The widget stays in view

- **WHEN** the inspector opens beside the canvas for a widget that the redrawn rows have pushed below the fold
- **THEN** once the layout has settled the widget is scrolled into view

### Requirement: One conversation builds and edits

A message SHALL be answered with one outcome: widgets added or replaced, a question, a text answer, or a proposal to remove widgets. A change SHALL be validated and stored as a new version as an edit is today, with its layout computed by the row rules: `modelLayout` when the dashboard had no widget other than a `Filter`, `mergeLayout` otherwise (`layout-rules` "A layout from the model" and "A widget added or changed later"), so the stored layout has no empty row. A removal SHALL happen only when the person applies the proposal. When a removal is applied, the version it stores SHALL have its layout in rows: the layout is read with `layoutRows`, the removed widgets leave their rows, a row left empty goes, a row that lost a widget takes the default widths and keeps its height when that is at least the default height of the types left in it (otherwise it takes that default), every other row keeps its widths and height, and the result is written with `toLayout`, so no empty row is left, the ones that were already empty before included. A `Filter` that goes with the removal because all its targets were removed counts as removed; a `Filter` that stays with fewer targets moves nothing. The layout SHALL be stored in the version (not only drawn), so the canvas, the export and a share agree. The rule SHALL be one pure function of the widgets after the removal (`withoutWidgets`, the function "Remove widget" of the inspector also uses). A version saved from a model answer is stored in rows as well (see `generation-api` "A version saved from a model answer has no empty row"). Undo SHALL return the version before, with the layout last saved in it (`dashboard-versions` "A layout change adds no version").

#### Scenario: The first message

- **WHEN** a new empty dashboard gets the message "Monthly revenue by plan"
- **THEN** the model's widgets are added in rows with the default sizes, a version is stored and the changed widgets are highlighted

#### Scenario: A removal

- **WHEN** the model proposes removing two widgets
- **THEN** the panel lists them as change rows with no action word and, only if this is the latest answer, the button "Remove 2 widgets", and nothing is removed until the person presses it

#### Scenario: A turn is undone

- **WHEN** the person chooses Undo on a turn that changed widgets
- **THEN** the dashboard returns to the version before that turn, with the layout last saved in it

#### Scenario: A table and the only Filter removed

- **GIVEN** a Filter at row 0 (h 1) alone in its row, four KPI cards at row 1 (h 2), two charts at row 3 (h 4) and a table at row 7 (h 5)
- **WHEN** the person applies the removal of the table and the Filter
- **THEN** the stored version has the KPI cards at row 0 and the charts at row 2, with the same widths and heights, the filter bar is gone and no empty band is drawn above the KPI cards

#### Scenario: A widget removed from the middle

- **WHEN** a chart that alone occupies rows 2 to 5 is removed and a table starts at row 6
- **THEN** the table is stored at row 2 and its width and height are unchanged

#### Scenario: A gap that was there before a removal

- **GIVEN** rows 4 and 5 hold no widget and a table at rows 8 to 12 is removed
- **WHEN** the removal is applied
- **THEN** rows 4 and 5 close as well as the rows of the table, the widgets below move up, and Undo brings the old layout back

#### Scenario: A removal that empties no row

- **WHEN** a KPI card in a row of three KPI cards is removed
- **THEN** no other row moves or changes, and the two KPI cards left share their row at 6 and 6 with the same height

#### Scenario: Undo after a removal

- **GIVEN** a removal that closed two rows
- **WHEN** the person chooses Undo
- **THEN** the dashboard returns to the version before, with every widget at the `row` it had there

#### Scenario: A change that leaves a gap

- **WHEN** the model's change replaces a chart and its answer leaves rows 2 and 3 empty with a table at row 4
- **THEN** the stored version has no empty row and the panel shows the stored dashboard

#### Scenario: A change closes an old gap

- **GIVEN** the stored dashboard has an empty row 5
- **WHEN** a message stores a change to a widget in row 0
- **THEN** the stored version has no empty row and Undo returns the version before with the gap
