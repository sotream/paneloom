## ADDED Requirements

### Requirement: The date column of a weekly chart table is headed "Week of"

In the table view of a `LineChart` and of a `BarChart`, the header of a dimension column whose bucket is `week` SHALL read "Week of" and its cells SHALL stay as written by the chart tables ("1 Dec 2025"). The headers of other columns and other buckets SHALL stay the aliases of the result.

#### Scenario: A weekly line chart as a table

- **WHEN** a line chart with a week bucket shows as a table
- **THEN** the first column is headed "Week of" and its cells read like "1 Dec 2025"

#### Scenario: A monthly chart

- **WHEN** the bucket is month
- **THEN** the header is the alias of the column
