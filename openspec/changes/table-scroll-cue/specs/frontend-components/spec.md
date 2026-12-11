## MODIFIED Requirements

### Requirement: Table sort and rows that fit

The widget SHALL start in the order of `props.sort`, or in the order returned when there is none. A click on a header SHALL sort every fetched row by that column (`nextSort`, `sortRows`), with missing values last in both directions. The widget SHALL show as many rows as fit its body (`visibleRowCount`), SHALL show all rows while its height is unknown, and SHALL say what it did in a note that is always shown: "{shown} of {n} rows", followed by " · sorted by {label}, highest first" or " · sorted by {label}, lowest first" when a sort is set. When rows are hidden the note SHALL have the action "Show all", which shows every row. After "Show all" the rows SHALL scroll inside the table (a `ScrollArea` of the design-system `DataTable`, see `data-table` "A table that scrolls shows that it does") and the note SHALL read "{k} of {n} rows" (with the same sort text), where k is the number of rows in view at the top, while more rows follow below, and "All {n} rows" (with the same sort text) once the end of the rows is in view; it SHALL be true of what the person sees.

#### Scenario: Sort by a header

- **WHEN** the user clicks the header "MRR, $" twice
- **THEN** the rows are first highest first, then lowest first, the header carries `aria-sort`, and the note names the sort

#### Scenario: Missing values

- **WHEN** a column is sorted in either direction and some rows have no value
- **THEN** those rows are last

#### Scenario: Rows cut

- **WHEN** 25 rows are fetched and 7 fit
- **THEN** 7 are shown, the note says "7 of 25 rows" and offers "Show all"

#### Scenario: Show all

- **WHEN** 13 rows are fetched, 6 fit, and the person chooses "Show all"
- **THEN** the table is a scroll region with a thin scrollbar in its own track and a fade over its bottom edge, the note reads "6 of 13 rows", and after scrolling to the last row it reads "All 13 rows" and the fade is gone

### Requirement: One table mode for every chart

The table view of a `LineChart` ("Show as table") SHALL be the same table as a `BarChart`'s: the design-system `DataTable` of every fetched row at the full width of the widget, with the columns of the run result (the date column headed and written as for `chart-table-dates` and `designer-round-4`, one column per measure formatted by the chart's `yFormat` and right-aligned by its type), the note "All <n> rows" (while more rows follow below the view it reads "<k> of <n> rows", k being the rows in view) and no action: the way back to the chart is the header's toggle (named "Show as chart" while the table shows), which is the only way back. The table SHALL stay inside the widget's height and scroll inside it as the `DataTable` does, and the widget SHALL NOT grow. The note SHALL have no button. Both charts SHALL draw the table through one function.

#### Scenario: A weekly line chart as a table

- **WHEN** a line chart with 13 weekly points and two measures is shown as a table
- **THEN** a `DataTable` fills the widget's width with the headers "Week of" and the two measure names, the dates read like "1 Dec 2025", the numbers are right-aligned, and the note reads "All 13 rows"

#### Scenario: Back to the chart

- **WHEN** the person presses the header toggle, now named "Show as chart"
- **THEN** the chart shows again and the toggle is named "Show as table" again

#### Scenario: The card does not grow

- **WHEN** a 6x4 line chart with 13 rows is shown as a table
- **THEN** the card keeps its grid height and the rows scroll inside the table

#### Scenario: Formats

- **WHEN** `yFormat` is `currency` and the source has a currency
- **THEN** every measure cell is written as money in that currency and right-aligned

#### Scenario: Same as the bar chart

- **WHEN** a line chart and a bar chart are shown as tables
- **THEN** both use the same wrapper and note, and neither note has an action

