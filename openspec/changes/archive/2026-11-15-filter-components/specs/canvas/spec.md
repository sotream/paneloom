## ADDED Requirements

### Requirement: Filters are drawn with the filter components

The canvas SHALL draw every `Filter` widget of a dashboard as a `FilterTrigger` with its `FilterPopover` inside one `FilterBar` above the grid, in layout order (row, then column), and the grid SHALL NOT draw them as cards. A `Filter` with `control: "select"` SHALL offer one value (sent to the server as a string, or `null` for the "(No <label>)" row, as today) and with `control: "multiselect"` several (sent as an array, with no "(No <label>)" row and no "Select all" for a `select`); a `Filter` with `control: "date_range"` SHALL keep its two date inputs, inside the bar. A choice SHALL be sent when "Apply" is pressed and the targets SHALL be re-run as before; the choices SHALL stay view state. Each trigger SHALL have an icon button "Edit <label> with AI" that opens the inspector for that widget. The bar's text "Applies to N of M widgets" SHALL count, over the filters that have a value, the widgets they target (M) and those the server applied at least one of them to (N), and SHALL NOT show while no filter has a value. "Reset" SHALL clear every choice and SHALL be disabled while none is chosen. A dashboard without a `Filter` widget SHALL have no bar. The "Not filtered by" mark SHALL stay as it is. No catalog, schema, API, server or prompt change.

#### Scenario: A multiselect

- **WHEN** a person opens the Plan filter (`multiselect`), checks Pro and Enterprise and presses "Apply"
- **THEN** the request carries `["Pro", "Enterprise"]` for that filter and the targets re-run

#### Scenario: A select

- **WHEN** the Owner filter is a `select` and the person chooses "ann"
- **THEN** the request carries the string "ann", and choosing "bob" replaces it

#### Scenario: The no-value row

- **WHEN** the person chooses "(No owner)" in a `select`
- **THEN** the request carries `null` for that filter

#### Scenario: Not offered for several values

- **WHEN** the filter is a `multiselect`
- **THEN** the popover has "Select all" and no "(No <label>)" row

#### Scenario: Applies to

- **WHEN** two filters have a value, and together they target three widgets and were applied to two
- **THEN** the bar reads "Applies to 2 of 3 widgets"

#### Scenario: Reset

- **WHEN** a person presses "Reset"
- **THEN** every filter is empty, the targets re-run without filters, and "Reset" is disabled

#### Scenario: The filters are not cards

- **WHEN** a dashboard has a Filter and four other widgets
- **THEN** the grid has the four widgets and the Filter is in the bar above, and its pencil opens its inspector

#### Scenario: A date range

- **WHEN** a Filter is a `date_range`
- **THEN** it keeps its two date inputs in the bar and its behaviour

### Requirement: The grid closes the rows a filter leaves

When the canvas draws the grid without the `Filter` widgets, it SHALL close the rows that those widgets alone occupied: a row index that a removed `Filter` covered (`row` to `row + h - 1`) and that no remaining widget covers SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`. A row index that was already empty before, and a space beside a remaining widget (a `Filter` next to a KPI), SHALL stay as it is. This SHALL be done when drawing only: the stored `layout` of every widget SHALL NOT change, and neither SHALL the validator, the pairing rule or what the inspector and "Undo" see.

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
- **THEN** the two empty rows stay and only the Filter's row is closed

#### Scenario: Stored layout

- **WHEN** the dashboard is saved after any edit
- **THEN** every widget, the Filters included, is saved with the `layout` it had
