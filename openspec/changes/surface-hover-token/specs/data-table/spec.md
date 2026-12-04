## MODIFIED Requirements

### Requirement: TableHeaderCell

`TableHeaderCell` SHALL be 32 px high with `space-2` padding, show the column label on one line in `text-subtle` and truncate it. Its alignment SHALL be `start` for text columns and `end` for number, currency, percent, date and delta columns. When the column is sorted it SHALL show an arrow (`ArrowDown` for `desc`, `ArrowUp` for `asc`) after the label and the label colour SHALL NOT change. On hover and on focus the whole cell SHALL use `surface-hover` and `text-default`. The label SHALL be the column label with the unit after a comma ("MRR, $"), never the field name.

#### Scenario: A sorted number column

- **WHEN** the column "MRR, $" is sorted `desc`
- **THEN** the label is right-aligned with `ArrowDown` after it and the header cell has `aria-sort="descending"`

#### Scenario: Hover

- **WHEN** the pointer is over a header cell
- **THEN** its background is `surface-hover` and its label `text-default`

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
