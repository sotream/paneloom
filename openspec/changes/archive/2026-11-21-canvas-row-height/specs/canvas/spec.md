## MODIFIED Requirements

### Requirement: Grid placement

The canvas SHALL render each widget as a `section` with an accessible name equal to its `props.title` (or `props.label` for a `Filter`), placed in a CSS grid whose columns, row unit, gutter and padding come from the variables `--layout-columns`, `--layout-row-unit`, `--layout-gutter`, `--layout-widget-padding`. The column count follows the canvas width, as in `widget-inspector` "Grid by canvas width": from 960 px wide each widget is placed with `grid-column: <col+1> / span <w>` and `grid-row: <row+1> / span <h>`; from 600 to 959 px the grid has 6 columns, each widget spans `ceil(w / 2)` columns (at most 6) and is placed in the order of `(row, col)` with automatic rows; below 600 px the grid has one column in the same order. The DOM order SHALL be the order of `(row, col)` at every width (so the reading and tab order match the layout).

A widget's height SHALL be `h × --layout-row-unit + (h − 1) × --layout-gutter` in every column mode, so a widget of `h` rows is the same height at 12, 6 and 1 columns. The column count changes only the width. In 6 and 1 columns the widget's `minHeight` SHALL be `calc(var(--layout-row-unit) * h + var(--layout-gutter) * (h - 1))`; a widget grows past that height when its content is taller.

#### Scenario: Wide

- **GIVEN** a matchMedia stub for 1280 px
- **THEN** the section "Leads per month" has the inline grid placement `grid-column: 4 / span 9` and `grid-row: 1 / span 4`, and the DOM order is `leads-total`, `leads-per-month`, `leads-by-stage`, `recent-leads`

#### Scenario: Tablet and phone

- **GIVEN** stubs for 800 px and for 400 px
- **THEN** at 800 px "Leads per month" spans `5` columns and `leads-total` spans `2`; at 400 px every section spans the one column; the order is unchanged

#### Scenario: Breakpoints by canvas width

- **WHEN** the canvas is 1040, 880 and 500 px wide
- **THEN** the grid has 12, 6 and 1 columns

#### Scenario: A 6×4 widget is 336 px high in every column mode

- **GIVEN** a widget with `w` 6 and `h` 4
- **WHEN** the canvas is 1040 px wide (12 columns), 880 px wide (6 columns) and 500 px wide (1 column)
- **THEN** its height is 336 px in each mode: at 12 columns it spans four rows with three gutters between them; at 6 and 1 columns its `minHeight` is `calc(var(--layout-row-unit) * 4 + var(--layout-gutter) * (4 - 1))`, which is 336 px with the tokens of this design system
