## ADDED Requirements

### Requirement: One table mode for every chart

The table view of a `LineChart` ("Show as table") SHALL be the same table as a `BarChart`'s: the design-system `DataTable` of every fetched row at the full width of the widget, with the columns of the run result (the date column headed and written as for `chart-table-dates` and `designer-round-4`, one column per measure formatted by the chart's `yFormat` and right-aligned by its type), the note "All <n> rows" and the action "Show as chart". The table SHALL stay inside the widget's height and scroll inside it as the `DataTable` does, and the widget SHALL NOT grow. "Show as chart" SHALL clear the same frame state as the header button. Both charts SHALL draw the table through one function.

#### Scenario: A weekly line chart as a table

- **WHEN** a line chart with 13 weekly points and two measures is shown as a table
- **THEN** a `DataTable` fills the widget's width with the headers "Week of" and the two measure names, the dates read like "1 Dec 2025", the numbers are right-aligned, and the note reads "All 13 rows"

#### Scenario: Back to the chart

- **WHEN** the person chooses "Show as chart"
- **THEN** the chart shows again and the header button is no longer pressed

#### Scenario: The card does not grow

- **WHEN** a 6x4 line chart with 13 rows is shown as a table
- **THEN** the card keeps its grid height and the rows scroll inside the table

#### Scenario: Formats

- **WHEN** `yFormat` is `currency` and the source has a currency
- **THEN** every measure cell is written as money in that currency and right-aligned

#### Scenario: Same as the bar chart

- **WHEN** a line chart and a bar chart are shown as tables
- **THEN** both use the same wrapper, note and action
