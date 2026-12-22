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

`visibleRowCount` SHALL return floor((body height − 32 − 8 − 28) / 32), never below 0. `columnWidths` SHALL keep at most 8 columns and SHALL hide columns until the widths of the columns fit the width: for a table with `scrollLabel` the widths of "Column widths", for a table without it the content columns plus 120 px for each text column. It SHALL hide priority 3 first, then 2, the rightmost of a priority first, and NEVER priority 1 for width. When more than 8 columns are priority 1 the cap SHALL drop the rightmost of them. The hidden count SHALL be available for the note summary.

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

A column of a `DataTable` with `scrollLabel` (every table on the canvas) SHALL be as wide as its longest text, header included, within 72 and 280 px. The width SHALL be the larger of `7 px × h + 20 px` (`h` the characters of the header label, with 20 px for the sort arrow, always, so that sorting does not change it) and `7 px × v` (`v` the characters of the longest formatted value of EVERY row of the result), plus 16 px of padding, clamped to 72..280 px. It SHALL be computed from the strings, never from the DOM, once per result, and SHALL NOT change on scroll, on sort, or when the rows in view change. The table SHALL be as wide as its columns: it SHALL NOT stretch to the widget, and when the columns are wider than the widget the scroll area SHALL scroll sideways with the header still sticky. When columns are hidden for width ("Rows and columns that fit"), the widths are those of the columns that remain. A `DataTable` without `scrollLabel` SHALL keep the widths it had: number, currency, percent, date and delta columns 72 to 120 px, the text columns sharing what remains, first one with twice the share, none under 120 px, spare width given to the text columns.

#### Scenario: Content columns

- **WHEN** a number column's longest value is "4,820" (5 characters) and its header is "MRR, $" (6 characters)
- **THEN** the header counts 6 × 7 + 20 = 62 px, the value 5 × 7 = 35 px, and the column is 62 + 16 = 78 px wide

#### Scenario: A long value

- **WHEN** a text column's longest value is 200 characters
- **THEN** the column is 280 px wide, every value wider than the room of its column ends with an ellipsis, and its full text is in the tooltip

#### Scenario: The header counts

- **WHEN** the header "Customer lifetime value" is longer than every value in its column
- **THEN** the column is as wide as the header, its sort arrow and its padding

#### Scenario: One long value far down

- **WHEN** the one value of 60 characters in a column of 10,000 rows is the 9,000th
- **THEN** the column is 280 px wide before the person scrolls, and stays 280 px at the top, at the 9,000th row and after a sort

#### Scenario: Few columns

- **WHEN** a table with three columns of 120, 90 and 80 px is in a widget 1,000 px wide
- **THEN** the table is 290 px wide at the start of the scroll area and no column is wider than its content

#### Scenario: Wider than the widget

- **WHEN** the columns that remain add up to 1,300 px in a widget 1,000 px wide
- **THEN** the scroll area scrolls sideways, the header row stays at the top above its columns

#### Scenario: Two text columns

- **WHEN** a `DataTable` has no `scrollLabel` and two text columns share 600 px
- **THEN** the first gets 400 px and the second 200 px, as before; with `scrollLabel` each is as wide as its content and the table does not fill the 600 px

#### Scenario: The minimum

- **WHEN** a column's header and values are "id" and "7"
- **THEN** the column is 72 px wide, and in a table without `scrollLabel` a text column's share under 120 px is still 120 px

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

A `DataTable` with `scrollLabel` SHALL draw its rows in a `ScrollArea` that is a focusable region named by `scrollLabel` with the sticky header, so the scroll is visible in a fixed-height widget. The note SHALL read `summary` and SHALL NOT change while the person scrolls, resizes or reaches the end: it describes the data, not the rows in view. The `moreSummary` prop SHALL NOT exist. The hidden-columns suffix is kept.

#### Scenario: A note that is true

- **WHEN** a table of 13 rows shows 6 of them, with `summary` "13 rows", and the person scrolls to the last row
- **THEN** the note reads "13 rows" before, during and after the scroll

#### Scenario: A table that fits

- **WHEN** all rows are in view
- **THEN** the note reads `summary`, and there is no scrollbar and no fade

#### Scenario: The cue is the table

- **WHEN** rows follow below the ones in view
- **THEN** the scrollbar and the fade over the last row show it, and the note does not

### Requirement: The table body scrolls, the notes stay

A `DataTable` in a widget SHALL give its scroll area the height the body leaves under the notes block (8 px, the first note 28 px, each next 20 px: the geometry of the notes' own change, not redefined here). The notes are outside the scroll and stay visible and whole while the person scrolls. The scroll area SHALL be at least 64 px (the sticky header and one row); below that, the notes collapse as in "The notes collapse into one line". The table never makes its widget taller.

#### Scenario: Two notes and a long table

- **WHEN** a `DataTable` 12 × 5 (body 424 − 86 = 338 px) has 40 rows, its own note "40 rows" and one data note
- **THEN** the scroll area is 282 px high (338 − 56), every row and the sticky header are in it and scroll, there is no "Show all", and both notes stay visible and whole below it at every scroll position

#### Scenario: Three notes in a small table

- **WHEN** a `DataTable` 6 × 3 in `low_confidence` (body 248 − 86 − 44 = 118 px, one-line footer hint) has three notes (76 px, the table's own and two data notes), which leaves 42 px, below 64
- **THEN** the notes are one 28 px line (36 px with its gap) with a tooltip that lists the three, the scroll area is 82 px high (118 − 36), and the widget is still 248 px high; with a two-line footer hint (body 102) the scroll area is 66 px

#### Scenario: Taller

- **WHEN** that widget is made 6 × 5
- **THEN** the three notes are shown separately again and the scroll area grows (body 338 − 44 = 294; 294 − 76 = 218 px)

### Requirement: A canvas table always scrolls

A `DataTable` in a widget SHALL give access to every row in one scroll area under a sticky header, and SHALL draw only the rows in view ("A canvas table draws only the rows in view"). It SHALL NOT cut the rows to those that fit and SHALL NOT offer "Show all" or "Show fewer". The table's own note ("<n> rows") is one of the notes of the block, stacked with the data notes.

#### Scenario: Forty rows

- **WHEN** a canvas table has 40 rows
- **THEN** all 40 are reachable by scrolling and there is no "Show all"

### Requirement: A canvas table draws only the rows in view (1 of 2)

A `DataTable` with `scrollLabel` SHALL draw only the rows that are in the scroll area and 8 rows more above and below (the overscan), whatever the number of rows. A row SHALL be 32 px high and its cells SHALL NOT wrap.

#### Scenario: Fixed rows

- **WHEN** a value is longer than its column
- **THEN** it ends with an ellipsis on one line and the row stays 32 px high

### Requirement: A canvas table draws only the rows in view (2 of 2)

The scroll height SHALL stand for every row: the header's 32 px plus 32 px for each row, made by two spacer rows (`aria-hidden`) above and below the drawn rows. The header SHALL stay sticky. There SHALL be no second mode: a table of 12 rows and one of 10,000 rows use the same code. Where the height of the scroll area is not known the table SHALL draw the first 40 rows.

#### Scenario: A large result

- **GIVEN** a canvas table of 10,000 rows in a scroll area 282 px high
- **THEN** the scroll height is 320,032 px, at most 40 body rows are in the page, and the first row's text is in the first row

#### Scenario: Scrolled to the middle

- **WHEN** the scroll area is scrolled to the 5,000th row
- **THEN** the rows drawn are about the 4,992nd to the 5,018th, none is blank, the spacer rows keep the scroll height at 320,032 px, and the header is still at the top

#### Scenario: A small result

- **WHEN** a canvas table has 12 rows and all fit
- **THEN** all 12 are drawn, there is no scrollbar and the note says "12 rows"

#### Scenario: A fast scroll

- **WHEN** the scroll area is scrolled from the top to the end in one move
- **THEN** the last row is drawn and whole at the bottom edge

#### Scenario: Browser find

- **WHEN** the person uses the browser's find on a text that is in a row that is not drawn
- **THEN** it is not found (the accepted cost of #1204)

### Requirement: Accessibility of a windowed table (1 of 3)

The `<table>` of a canvas table SHALL have `aria-rowcount` equal to the number of rows plus 1 (the header), and every row that is drawn SHALL have `aria-rowindex`: 1 for the header and `i + 2` for the body row at position `i` (from 0) of the rows in their current order. The spacer rows SHALL be `aria-hidden`. 

#### Scenario: The names

- **GIVEN** a canvas table of 10,000 rows sorted by a column
- **THEN** `aria-sort` is on that header and the spacer rows are not in the accessibility tree

#### Scenario: Counts

- **GIVEN** a canvas table of 10,000 rows
- **THEN** the `<table>` has `aria-rowcount="10001"`, the header row has `aria-rowindex="1"`, and the first drawn body row has `aria-rowindex="2"`

#### Scenario: After scrolling

- **WHEN** the scroll area is scrolled so that the row at position 4,999 is the first one in view
- **THEN** that row has `aria-rowindex="5001"`

#### Scenario: After a sort

- **WHEN** the table is sorted by a column
- **THEN** the first body row has `aria-rowindex="2"` and shows the first row of the new order, and `aria-rowcount` is unchanged

### Requirement: Accessibility of a windowed table (2 of 3)

The scroll area SHALL be a focusable `region` named by `scrollLabel`, with a visible focus ring. The note "N rows" SHALL stay and SHALL say the number of all rows at every scroll position, and `aria-sort` SHALL stay on the sorted header.

#### Scenario: Focus is reachable

- **WHEN** the person tabs into the table
- **THEN** the scroll area, named by its label, is a tab stop with a visible ring in light and dark

### Requirement: Accessibility of a windowed table (3 of 3)

The scroll area SHALL take these keys when it is the target of the key (a focused header button keeps its own): ↑ and ↓ scroll by one row (32 px); PgUp and PgDn by the rows in view less one, at least one; Home to the first row; End to the last row, which SHALL be whole at the bottom edge of the scroll area. Each of these keys SHALL NOT also scroll the page; a key with Ctrl, Alt or Meta is left to the browser.

#### Scenario: End

- **WHEN** the scroll area has focus and the person presses End
- **THEN** the last row of the result is drawn, whole, at the bottom of the scroll area, its `aria-rowindex` is the number of rows plus 1, and the page did not scroll

#### Scenario: Home, Page keys and arrows

- **WHEN** the scroll area has focus and the person presses PgDn, ↓, PgUp, then Home
- **THEN** it scrolls by the rows in view less one, by one row, back by the rows in view less one, and to the top, in that order

#### Scenario: A header button keeps its keys

- **WHEN** a header's sort button has focus and the person presses ↓
- **THEN** the key is not taken by the scroll area

### Requirement: The 100 ms budget (1 of 2)

On a canvas table of 10,000 rows × 8 columns in headless Chrome, the first render of the result and a click on a header (a sort) SHALL each take under 100 ms of main-thread work (`TaskDuration` of the DevTools protocol, measured from the result reaching the page, or from the click, until two animation frames after the first body row is visible), as the median of five. In CI (`CI` is set; the shared runner is about three times slower than a developer machine) the first render SHALL take under 250 ms; the sort keeps its 100 ms.

#### Scenario: First render

- **GIVEN** a stubbed run result of 10,000 rows × 8 columns
- **WHEN** a fresh page shows the widget, five times
- **THEN** the median busy time is under 100 ms, and in CI under 250 ms

### Requirement: The 100 ms budget (2 of 2)

The two figures SHALL contain no long task (over 50 ms); in CI this holds for the sort only. After the sort the table SHALL show the first row of the new order at the top of the scroll area and the widths SHALL be those from before the sort.

#### Scenario: A sort

- **WHEN** the person clicks a number header, a text header, the same two again and one more time
- **THEN** the median busy time of the five clicks is under 100 ms, no long task is recorded, the table is at the first row, and the widths are those of before the first click

#### Scenario: The widths stay

- **WHEN** the table is scrolled, sorted, and scrolled again
- **THEN** the width of every column is the same at every step
