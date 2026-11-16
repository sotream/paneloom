## ADDED Requirements

### Requirement: Chart tables write dates like the chart

In the table view of a `LineChart` ("Show as table") and of a `BarChart` ("Show all" and the header button), a cell of a dimension that has a time bucket and an ISO value SHALL read like the chart's own labels with the year always written: a day or week bucket "1 Dec 2025" (a week by its start day, without "Week of"), a month "Dec 2025", a quarter "Q4 2025", a year "2025", an hour "1 Dec 2025, 14:00". The text SHALL come from the labels' existing formatters. A blank value SHALL keep its "(No <label>)" text and a value that is not an ISO date SHALL stay as it is. The `DataTable` widget and the inspector's Query tab SHALL keep their own date text.

#### Scenario: A week

- **WHEN** a line chart with a week bucket shows as a table and a row has `2025-12-01`
- **THEN** its date cell reads "1 Dec 2025"

#### Scenario: A month, a quarter, a year

- **WHEN** the bucket is month, quarter or year and the value is `2025-12-01`, `2025-10-01` or `2025-01-01`
- **THEN** the cell reads "Dec 2025", "Q4 2025" or "2025"

#### Scenario: An hour

- **WHEN** the bucket is hour and the value is `2025-12-01T14:00:00`
- **THEN** the cell reads "1 Dec 2025, 14:00"

#### Scenario: The bar chart's table

- **WHEN** a bar chart has a bucketed date dimension and the person chooses "Show all"
- **THEN** its date cells read as above

#### Scenario: A table widget

- **WHEN** a `DataTable` widget shows a date column
- **THEN** its date text is unchanged
