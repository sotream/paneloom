## ADDED Requirements

### Requirement: Bar chart is the design-system component

A `BarChart` widget SHALL render the design-system `BarChart`. With `categoryOrder` `value_desc` (the default) the categories SHALL be sorted largest first and cut to `top` (7 when unset) by `foldOther`; for a `summable` widget the rest SHALL be summed in one "Other · M categories" row placed last. With `categoryOrder` `natural` the rows SHALL keep the order the query returned, with nothing folded or cut. The value text SHALL be formatted with `yFormat`. The frontend SHALL NOT draw its own bar chart.

#### Scenario: Summable

- **WHEN** a summable widget has 16 categories and `top` 7
- **THEN** 7 rows and one "Other · 9 categories" row are shown, and the note says "Top 7 of 16 categories; the rest summed as Other" with the action "Show all"

#### Scenario: Not summable

- **WHEN** a widget that is not summable has 16 categories and `top` 7
- **THEN** 7 rows are shown, nothing is summed, and the note says "Top 7 of 16 categories" with the action "Show all"

#### Scenario: Natural order

- **WHEN** `categoryOrder` is `natural`
- **THEN** the rows are in the order returned and there is no note

#### Scenario: Show all

- **WHEN** the user chooses "Show all"
- **THEN** every category is shown with no "Other" row, and the note says "All 16 categories, largest first" with the action "Show top 7"

### Requirement: Table is the design-system component

A `DataTable` widget SHALL render the design-system `DataTable` with the widget's `columns` as its columns. A header is the column `label`, never the field name. Cells SHALL be formatted by column type: `number`, `currency` and `percent` with the catalog's number formats and no unit, `date` with the bucket of its dimension, `text` as text, and a missing value as a missing cell. A `delta` cell SHALL be built from the value of its `field` and the value of its `previous` column in the same row, and a missing previous SHALL show no comparison. A cell of the `threshold` column SHALL be marked only when its value is strictly above (`above`) or strictly below (`below`) `value`. The frontend SHALL NOT draw its own table for this widget, and the "Previous page" and "Next page" pager SHALL NOT exist.

#### Scenario: Labels and types

- **WHEN** a table has the column `{ field: "mrr", label: "MRR, $", type: "currency" }`
- **THEN** its header reads "MRR, $" and its cells are grouped numbers

#### Scenario: Delta

- **WHEN** a `delta` column has `previous` `mrr_prev`, a row has `mrr` 110 and `mrr_prev` 100, and `polarity` is `higher_is_better`
- **THEN** the cell shows a favourable rise of 10.0%

#### Scenario: Delta without previous

- **WHEN** a row has no value for the `previous` column
- **THEN** its delta cell shows no comparison and no error

#### Scenario: Threshold boundary

- **WHEN** `threshold` is `{ field: "churn", value: 5, direction: "above" }`
- **THEN** a cell of 6 is marked and a cell of 5 is not

### Requirement: Table sort and rows that fit

The widget SHALL start in the order of `props.sort`, or in the order returned when there is none. A click on a header SHALL sort every fetched row by that column (`nextSort`, `sortRows`), with missing values last in both directions. The widget SHALL show as many rows as fit its body (`visibleRowCount`), SHALL show all rows while its height is unknown, and SHALL say what it did in a note that is always shown: "{shown} of {n} rows", followed by " · sorted by {label}, highest first" or " · sorted by {label}, lowest first" when a sort is set. When rows are hidden the note SHALL have the action "Show all", which shows every row.

#### Scenario: Sort by a header

- **WHEN** the user clicks the header "MRR, $" twice
- **THEN** the rows are first highest first, then lowest first, the header carries `aria-sort`, and the note names the sort

#### Scenario: Missing values

- **WHEN** a column is sorted in either direction and some rows have no value
- **THEN** those rows are last

#### Scenario: Rows cut

- **WHEN** 25 rows are fetched and 7 fit
- **THEN** 7 are shown, the note says "7 of 25 rows" and offers "Show all"

### Requirement: Sort and show all are view-only

The sort the user picks and the "Show all" choice SHALL be view state of the widget. They SHALL NOT be saved in the dashboard or create a version, SHALL NOT be sent to the backend, and SHALL NOT be stored in the URL, `localStorage` or `sessionStorage`. They SHALL be lost on reload and when the widget's props change.

#### Scenario: Sorting makes no request

- **WHEN** the user sorts a table
- **THEN** no request is made, the dashboard version is unchanged and "Undo last change" is not offered

#### Scenario: Reload

- **WHEN** the page is reloaded after a sort
- **THEN** the table is in the order of `props.sort`, or in the order returned

### Requirement: States are unchanged

The empty, loading, slow, error and low-confidence states of a bar chart or table widget SHALL stay those of `WidgetShell` and "No data for this widget.", and the line "Showing the first N rows. The source has more." SHALL still show under a truncated result.

#### Scenario: Empty

- **WHEN** a bar chart or table widget has no rows after filtering
- **THEN** it shows "No data for this widget." and neither component is rendered
