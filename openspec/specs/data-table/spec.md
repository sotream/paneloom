# data-table Specification

## Purpose
TBD - created by archiving change add-bar-chart-data-table-note. Update Purpose after archive.

## Requirements

### Requirement: TableHeaderCell

`TableHeaderCell` SHALL be 32 px high with `space-2` padding, show the column label on one line in `text-subtle` and truncate it. Its alignment SHALL be `start` for text columns and `end` for number, currency, percent, date and delta columns. When the column is sorted it SHALL show an arrow (`ArrowDown` for `desc`, `ArrowUp` for `asc`) after the label and the label colour SHALL NOT change. On hover and on focus the whole cell SHALL use `surface-hover` and `text-default`. The label SHALL be the column label with the unit after a comma ("MRR, $"), never the field name.

#### Scenario: A sorted number column

- **WHEN** the column "MRR, $" is sorted `desc`
- **THEN** the label is right-aligned with `ArrowDown` after it and the header cell has `aria-sort="descending"`

#### Scenario: Hover

- **WHEN** the pointer is over a header cell
- **THEN** its background is `surface-hover` and its label `text-default`

### Requirement: TableCell

`TableCell` SHALL be 32 px high with `space-2` padding and one line that truncates, with the full value in a `Tooltip` on hover and on focus. The types SHALL be `text` (`text-default`, start), `number` (tabular figures, `text-default`, end, used for number, currency, percent and date, the unit living in the header), `threshold` (a number over the limit: `TriangleAlert` and the value in `data-semantic-threshold`, no fill), `missing` ("—" in `text-subtle`, end) and `delta` (the existing `Delta` with the comparison hidden). A cell with no previous period SHALL show a `none` delta. There SHALL be no `muted` type.

#### Scenario: A number

- **WHEN** a `number` cell has the value "4,820"
- **THEN** it is right-aligned with tabular figures and the header carries the unit

#### Scenario: A missing value

- **WHEN** a cell has no value
- **THEN** it shows "—" in `text-subtle`, right-aligned

#### Scenario: A long text

- **WHEN** a text value does not fit the column
- **THEN** it is cut with an ellipsis and its full text is in a Tooltip, and it does not wrap

### Requirement: DataTable

`DataTable` SHALL render a header row of `TableHeaderCell` with a 1 px `border-strong` line below and no fill, and body rows of `TableCell`, 32 px high with a 1 px `border-default` line below, with no zebra. On hover, on a device that has hover (`@media (hover: hover)`), the whole body row SHALL be `surface-hover`, its first cell rounded on the left and its last cell on the right with `radius-control`, so the row reads as one rounded band; the other rows SHALL NOT be dimmed, and the fill SHALL change over `motion-duration-hover` with `motion-ease-standard`. A touch device SHALL show no row hover. The header row keeps its own cell hover ("TableHeaderCell"). It SHALL render `<table>` semantics with `<th scope="col">` and `aria-sort`, and a `DataNote` that is ALWAYS shown, 8 px below the last row and pinned to the bottom. Column widths SHALL be fixed per column and the table SHALL NOT wrap text.

#### Scenario: The note is always there

- **WHEN** a table shows all of its rows
- **THEN** a `DataNote` still says how many rows exist

#### Scenario: Sorting

- **WHEN** a header cell is activated by click or by the keyboard
- **THEN** `onSortChange` is called with that column and the next direction, and the table shows the `sort` it was given

#### Scenario: Row hover

- **WHEN** the pointer is over the second body row of a table of three rows
- **THEN** every cell of that row is `surface-hover`, its first cell has `radius-control` on the left corners and its last cell on the right corners, and the cells of the first and third rows have no fill

### Requirement: Rows and columns that fit

`visibleRowCount` SHALL return floor((body height − 32 − 8 − 28) / 32), never below 0. `columnWidths` SHALL keep at most 8 columns and SHALL hide columns until the content columns plus 120 px for each text column fit the width: priority 3 first, then 2, the rightmost of a priority first, and NEVER priority 1 for width. When more than 8 columns are priority 1 the cap SHALL drop the rightmost of them. The hidden count SHALL be available for the note summary.

#### Scenario: A table 8 wide and 6 high

- **WHEN** the body height is 340 px
- **THEN** 8 rows fit

#### Scenario: A narrow widget

- **WHEN** the columns do not fit the width
- **THEN** priority 3 columns are hidden first, then priority 2, and the priority 1 columns stay whatever the width, and the note says how many columns are hidden

### Requirement: Sort order

`nextSort` SHALL return `desc` for a column that is not sorted, and the opposite direction for the column that is. A missing value SHALL sort last in both directions.

#### Scenario: A new column

- **WHEN** a column is activated that is not the sorted one
- **THEN** the result is that column, `desc`

#### Scenario: Missing values

- **WHEN** a column with missing values is sorted `asc` and then `desc`
- **THEN** the missing values are last in both

### Requirement: Column widths

`columnWidths` SHALL give number, currency, percent, date and delta columns the width of their content, estimated as 7 px per character of the longest of the header label (plus 20 px for the sort arrow) and the formatted values of the rows shown, plus 16 px of padding, and clamped to 72 to 120 px. It SHALL share the width that remains among the text columns, the first text column getting twice the share of each other text column and every text column at least 120 px. When columns are hidden for width, the widths SHALL be computed for the columns that remain. When the shown columns need less than the width, the text columns SHALL take the spare width by the same shares, and when there is no text column the first column SHALL take it, so the table fills its width.

#### Scenario: Content columns

- **WHEN** a number column's longest value is 5 characters and its header is "MRR, $"
- **THEN** its width is the estimated width of the longer of the two plus padding, between 72 and 120 px

#### Scenario: Two text columns

- **WHEN** two text columns share 600 px
- **THEN** the first gets 400 px and the second 200 px

#### Scenario: The minimum

- **WHEN** a text column's share would be under 120 px
- **THEN** it is 120 px, and columns are hidden by priority until the rest fit

#### Scenario: Few columns

- **WHEN** a table has three columns in a widget wider than they need
- **THEN** the text columns stretch and the table fills the width

### Requirement: The table measures its container

`DataTable` SHALL use the `width` it is given, and when none is given SHALL measure its container and lay out again when the container changes. Where measuring is not available it SHALL show every column at its minimum width.

#### Scenario: A resized widget

- **WHEN** the container becomes narrower
- **THEN** the columns are computed again and the note's hidden count follows

### Requirement: ScrollArea

The design system SHALL export `ScrollArea`, the one scroll box of tables, the SQL block and long lists. The scrolling element SHALL be a `div` (or a `pre` with `as="pre"`) that keeps the `role`, `tabIndex`, `aria-label` and `className` given to it, so it can be a focusable named region. It SHALL have a thin scrollbar (`scrollbar-width: thin`, `scrollbar-color` of `border-strong` on a transparent track) in a track of its own (`scrollbar-gutter: stable`), so the scrollbar never covers a cell. A soft fade over the bottom edge (a gradient from transparent to the surface colour of the place, `--scroll-fade`) SHALL show only while more content follows below, SHALL be gone at the end of the content, SHALL NOT be shown when the content fits, SHALL end before the scrollbar track (it never covers the scrollbar), SHALL be `aria-hidden` and SHALL take no pointer event (`pointer-events: none`). It SHALL read its state before the first paint (no flash of a missing or wrong fade), again on every scroll and whenever its size or its content's size changes, and SHALL call `onState({ more, el })` with it. It SHALL need no dependency and SHALL use no opacity (`display`).

#### Scenario: More below

- **WHEN** a `ScrollArea` holds content taller than itself and is at the top
- **THEN** the fade shows over the bottom edge, a click on the fade reaches the content under it, and the scrollbar is thin and in its own track

#### Scenario: The end

- **WHEN** the person scrolls to the end
- **THEN** the fade is gone

#### Scenario: Content that fits

- **WHEN** the content is not taller than the box
- **THEN** there is no fade

### Requirement: A table that scrolls shows that it does

A `DataTable` with `scrollLabel` SHALL draw its rows in a `ScrollArea` that is a focusable region named by `scrollLabel` with the sticky header, so the scroll is visible in a fixed-height widget. With `moreSummary`, the note SHALL read `moreSummary(k)`, k being the number of whole body rows in view at the top, while more rows follow below, and `summary` once the end is in view or when everything fits (the hidden-columns suffix is kept in both). The number is at least 1 and SHALL NOT change while the person scrolls. The note and the fade SHALL switch in the same frame.

#### Scenario: A note that is true

- **WHEN** a table of 13 rows shows 6 of them, with `summary` "All 13 rows" and `moreSummary` "{k} of 13 rows"
- **THEN** the note reads "6 of 13 rows" until the last row is in view, then "All 13 rows"

#### Scenario: A table that fits

- **WHEN** all rows are in view
- **THEN** the note reads `summary`, and there is no scrollbar and no fade
