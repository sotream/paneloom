## MODIFIED Requirements

### Requirement: Grid placement

The canvas SHALL render each widget as a `section` named by its `props.title` (`props.label` for a `Filter`), in rows: `layoutRows` of the stored layout, each drawn by `rowLines` at the canvas width, not the viewport width (`layout-rules`). The DOM order SHALL be the reading order of the rows at every width, so reading and tab order match what is drawn. Drawing SHALL NOT change the stored layout.

#### Scenario: Wide

- **GIVEN** the fixture `crm-overview` (`leads-total` and `leads-per-month` start at row 0, `leads-by-stage` and `recent-leads` at row 4) on a canvas of 1040 px
- **THEN** the first line holds "Leads total" and "Leads per month" in the proportion 3 to 9, both 336 px high; the second holds "Leads by stage" and "Recent leads" at 6 to 6, both 424 px high; and the DOM order is `leads-total`, `leads-per-month`, `leads-by-stage`, `recent-leads`

#### Scenario: Tablet and phone

- **GIVEN** the same dashboard on canvases of 800 px and 400 px
- **THEN** at 800 px "Leads total" and "Leads per month" share the first line at equal widths, both 336 px high, and the second row is one line; at 400 px every section is a line of its own; the order is unchanged

#### Scenario: Breakpoints by canvas width

- **WHEN** the canvas is 1040, 880 and 500 px wide
- **THEN** at 1040 and 880 px the rows are drawn side by side (four KPI cards in one line), and at 500 px every widget is a line of its own

#### Scenario: A 6×4 widget is 336 px high in every column mode

- **GIVEN** a row of two charts with `h` 4
- **WHEN** the canvas is 1040 px wide (one line), 610 px wide (two lines) and 500 px wide (one column)
- **THEN** each chart is 336 px high in each case, and its content does not make it taller

## ADDED Requirements

### Requirement: The size of a drawn line

A line's widgets SHALL sit side by side filling the canvas width, at the widths `rowLines` gives, with `--layout-gutter` between widgets and lines. They SHALL all be `h × --layout-row-unit + (h − 1) × --layout-gutter` high for the line's `h` and SHALL NOT grow with their content; the body fits that height. The row unit, gutter and widget padding come from the `--layout-*` tokens. Height depends on the canvas width only through the lines.

#### Scenario: Equal widths

- **WHEN** a line is drawn with equal widths
- **THEN** its widgets have the same width and the row's height

### Requirement: Resizing a row drawn equally

A row drawn in one line at equal widths SHALL keep its width handles and separators, and a resize SHALL change the stored `w` as before; the drawing stays equal until the new proportions give every widget its minimum width.

#### Scenario: Back to proportions

- **GIVEN** a row `[8, 4]` of charts drawn equally at 652 px
- **WHEN** the window widens so that 4 of 12 is 300 px or more
- **THEN** the row is drawn 8 to 4
