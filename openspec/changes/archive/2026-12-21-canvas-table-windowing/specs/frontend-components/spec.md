## MODIFIED Requirements

### Requirement: Table sort and rows that fit

The widget SHALL start in the order of `props.sort`, or in the order returned when there is none. A click on a header SHALL sort every fetched row by that column (`nextSort`, `sortRows`), with missing values last in both directions, and SHALL show the first row of the new order. The widget SHALL give access to every fetched row in one scroll area under a sticky header ("The table body scrolls, the notes stay" of `data-table`), drawing only the rows in view ("A canvas table draws only the rows in view" of `data-table`); a sort SHALL change the order of the rows and SHALL NOT change the widths of the columns. It SHALL NOT cut the rows to those that fit and SHALL NOT offer "Show all" or "Show fewer". The note is "The note of a table".

#### Scenario: Sort by a header

- **WHEN** the user clicks the header "MRR, $" twice
- **THEN** the rows are first highest first, then lowest first, the header carries `aria-sort`, and the note names the sort

#### Scenario: Missing values

- **WHEN** a column is sorted in either direction and some rows have no value
- **THEN** those rows are last

#### Scenario: Rows cut

- **WHEN** 25 rows are fetched and 7 fit the scroll area
- **THEN** all 25 are reachable in the scroll area, the note says "25 rows" and there is no "Show all"

#### Scenario: Show all

- **WHEN** 13 rows are fetched and 6 fit
- **THEN** the table is a scroll region with a thin scrollbar and a fade over its bottom edge, and the note reads "13 rows" before, during and after scrolling to the last row

#### Scenario: A large result

- **WHEN** 10,000 rows are fetched
- **THEN** only the rows in view and a few above and below are in the page, the note reads "10,000 rows" at every scroll position, and a click on a header takes under 100 ms of main-thread work
