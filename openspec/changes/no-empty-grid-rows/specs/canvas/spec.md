## MODIFIED Requirements

### Requirement: The grid closes the rows a filter leaves

When the canvas draws the grid without the `Filter` widgets, it SHALL close every empty row: a row index that no drawn widget covers (`row` to `row + h - 1`), the rows that the `Filter` widgets alone occupied included, SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`. A row index that was already empty before SHALL close too, and a space beside a remaining widget (a `Filter` next to a KPI) SHALL stay as it is. The pass SHALL be one rule: every row that no drawn widget covers closes. This SHALL be done when drawing only: drawing SHALL NOT change the stored `layout` of any widget, and neither SHALL it change the validator, the pairing rule or what the inspector and "Undo" see. It applies to the `Filter` widgets that are still on the dashboard. When a `Filter` is removed by a version that is stored (chat Apply, see `chat-panel` "One conversation builds and edits"), the stored `layout` SHALL be closed by that removal, with every empty row closed as `chat-panel` "One conversation builds and edits" says, so the last `Filter` going leaves no band in the stored version either, and the canvas SHALL draw the stored result as it is. A version saved from a model answer is stored with every empty row closed (`generation-api`), so the pass changes a layout only for a dashboard stored before that. The `LayoutThumbnail` of the Dashboards page already follows the same rule (`app-navigation`), so the canvas and the thumbnail agree; export, share and the email report render no grid rows.

#### Scenario: A Filter alone in the first row

- **WHEN** a `Filter` at row 0, h 1, is the only widget in row 0 and a KPI starts at row 1
- **THEN** the grid starts with the KPI at its top, with no empty band, and the stored `row` of the KPI is still 1

#### Scenario: A Filter beside a KPI

- **WHEN** a `Filter` at col 9 and a KPI at col 0 are both in row 0 and a chart starts at row 2
- **THEN** the KPI keeps its place, the space where the Filter was stays empty, and the chart does not move

#### Scenario: A taller Filter

- **WHEN** a `Filter` at row 0 with h 2 is beside a KPI at row 0 with h 1, and a chart starts at row 2
- **THEN** row 1, which only the Filter covered, is dropped and the chart moves up by one

#### Scenario: A gap that was already there

- **WHEN** rows 4 and 5 hold no widget and no Filter, and a Filter alone in row 0 is removed
- **THEN** the two empty rows and the Filter's row are all closed when drawn, the stored `row` values stay

#### Scenario: Canvas and thumbnail agree

- **WHEN** a stored dashboard has empty rows 4 and 5 with a widget below them
- **THEN** the canvas and the `LayoutThumbnail` both draw the widgets below with no empty band, and the stored `row` values stay

#### Scenario: Stored layout

- **WHEN** the dashboard is saved after any edit
- **THEN** every widget, the Filters included, is saved with the `layout` it had

#### Scenario: The last Filter removed by Apply

- **WHEN** a removal that includes the only `Filter` is applied
- **THEN** the filter bar is gone, the rows only the `Filter` occupied are closed in the stored version, and the canvas draws no empty band
