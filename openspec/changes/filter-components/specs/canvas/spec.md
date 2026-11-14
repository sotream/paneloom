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
