## MODIFIED Requirements

### Requirement: Table sort and rows that fit

The widget SHALL start in the order of `props.sort`, or in the order returned when there is none. A click on a header SHALL sort every fetched row by that column (`nextSort`, `sortRows`), with missing values last in both directions. The widget SHALL render every fetched row in one scroll area with a sticky header ("The table body scrolls, the notes stay" of `data-table`); it SHALL NOT cut the rows to those that fit and SHALL NOT offer "Show all" or "Show fewer". The note is "The note of a table".

#### Scenario: Sort by a header

- **WHEN** the user clicks the header "MRR, $" twice
- **THEN** the rows are first highest first, then lowest first, the header carries `aria-sort`, and the note names the sort

#### Scenario: Missing values

- **WHEN** a column is sorted in either direction and some rows have no value
- **THEN** those rows are last

#### Scenario: Every row, scrolling

- **WHEN** 25 rows are fetched and 7 fit the scroll area
- **THEN** all 25 are in the scroll area, the note says "25 rows" and there is no "Show all"

#### Scenario: Scrolling to the last row

- **WHEN** 13 rows are fetched and 6 fit
- **THEN** the table is a scroll region with a thin scrollbar and a fade over its bottom edge, and the note reads "13 rows" before, during and after scrolling to the last row

### Requirement: The note of a table

The note of a `DataTable` widget and of the table of "Show all" of a bar chart SHALL describe the data: "<n> rows" (n grouped, "12,480"), the same at any scroll position, height or way of opening; then " · sorted by {label}, highest first" (or "lowest first") when a sort is set, and the hidden-columns suffix. When the result is cut at the row limit (`truncated`) it SHALL read "First <rowCount> rows". A `DataTable` widget hides no rows (it scrolls) and so has no "Show all" or "Show fewer"; its note is one of the stacked notes of the widget with the data notes ("The notes collapse into one line" of `line-chart`). There is no viewport counter.

#### Scenario: Ordinary

- **WHEN** 15 rows are fetched
- **THEN** the note reads "15 rows" at the default height, after the header toggle, and at any scroll position

#### Scenario: Sorted

- **WHEN** 15 rows are sorted by "MRR, $" highest first
- **THEN** the note reads "15 rows · sorted by MRR, $, highest first"

#### Scenario: Cut at the row limit

- **WHEN** the result has `truncated` true and `rowCount` 10000
- **THEN** the note reads "First 10,000 rows" and the line "Showing the first 10000 rows. The source has more." stays under the table
