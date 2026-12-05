## MODIFIED Requirements

### Requirement: Layout thumbnail

The `LayoutThumbnail` SHALL be a 16:10 frame (384 × 240 at three columns in a 1200 page) on `surface-sunken` with a 1 px `border-default` and `radius-widget`, hidden from assistive technology, with no text and no data. It SHALL draw the dashboard's layout as a schematic: each widget as a cell at its place on the 12-column grid with a 4 px gap, in the glyph of its component: `KpiCard` a label bar and a value bar, `LineChart` a polyline, `BarChart` horizontal bars that shorten downwards, `DataTable` a header bar and row bars; cells SHALL be `surface-default` with `border-default` and `radius-control`, bars and lines `border-strong`. A `Filter` widget SHALL NOT be drawn. Rows that no drawn widget covers SHALL close up: a row index that no drawn widget covers is dropped and every cell below it moves up by the number of dropped rows above it, so the drawing has no empty band (this is stated here on its own, with the same effect as the canvas rule); the scaling counts the rows left after closing. The drawing SHALL fill the frame's inner area: its rows are scaled to the height, with a floor of three rows' worth, and a layout taller than that is scaled down to fit. The `empty` variant, for a dashboard with no widget, SHALL draw dashed `border-strong` outlines of a typical layout at 70% opacity and, centred, a label on `surface-default` with a 1 px `border-default` showing the `layout-grid` icon and "No widgets yet" in `label` and `text-subtle`. Every glyph SHALL lie inside its cell, and no bar, line point or row ends closer than 4 px to the cell's bottom edge. A `KpiCard` glyph has three states by the cell's height: full (the drawn paddings, 10 px), tight (the paddings shrink first, never below 4 px, label and value kept), and value-only (the label bar is dropped and the value bar is drawn centred vertically); the thresholds are in design.md. The thumbnail SHALL use token variables only.

#### Scenario: A mixed layout

- **WHEN** a layout has two KPI cards in the first row, a line chart and a bar chart in the second
- **THEN** the thumbnail shows two KPI glyph cells above a line-chart cell and a bar-chart cell, the cells in the grid's proportions

#### Scenario: One row

- **WHEN** a layout is a single row of three KPI cards
- **THEN** the cells are drawn at the top at the height of one row of a three-row layout, not stretched to the frame

#### Scenario: No widget

- **WHEN** a dashboard has no widget
- **THEN** the thumbnail is the dashed variant with the label "No widgets yet" and nothing else

#### Scenario: A filter

- **WHEN** a layout holds a `Filter` widget
- **THEN** no cell is drawn for it

#### Scenario: A Filter row leaves no band

- **WHEN** a layout has a `Filter` alone in row 0, two KPI cards in row 1 and a line chart, a bar chart and a table below
- **THEN** the first drawn cell starts at the top inset, the rows below it are not lower because of the Filter's row, and no empty band is left

#### Scenario: Any empty row closes

- **WHEN** no drawn widget covers row 3 of a layout with widgets above and below it
- **THEN** row 3 is dropped, the cells below it move up and the drawing has no gap there

#### Scenario: A Filter beside a KPI

- **WHEN** a `Filter` and a KPI card are both in row 0
- **THEN** the KPI cell is drawn in row 0 and the row is not dropped

#### Scenario: A KPI in a roomy cell

- **WHEN** a `KpiCard` cell is 40 px high or more
- **THEN** its label bar and value bar are drawn with 10 px paddings and the value bar ends at least 10 px above the cell's bottom edge

#### Scenario: A KPI in a low cell

- **WHEN** a `KpiCard` cell is at least 28 px and less than 40 px high
- **THEN** the paddings shrink (never below 4 px), label and value are both drawn, and the value bar ends at least 4 px above the cell's bottom edge

#### Scenario: A KPI in a very low cell

- **WHEN** a `KpiCard` cell is less than 28 px high
- **THEN** only the value bar is drawn, centred vertically, and it ends at least 4 px above the cell's bottom edge

#### Scenario: Every glyph inside its cell

- **WHEN** a layout has a Filter row, one-row KPI cells and many rows
- **THEN** every bar, line point and row of every glyph lies inside its cell and none ends closer than 4 px to the cell's bottom edge
