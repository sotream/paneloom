## ADDED Requirements

### Requirement: A category with no value has a visible label

The frontend SHALL show a category whose value is `null`, `undefined`, an empty string or only whitespace as the text `(empty)` (the constant `EMPTY_CATEGORY` in `messages.ts`): as the `BarChart` category label, which makes its tooltip and accessible name read the same; in the text cells of a `DataTable` and in the dimension columns of the "Show all" table of a bar chart; as the x label of a `LineChart` point and of its table view; and as the option text of a `Filter` widget. A table cell of a number, currency, percent, date, threshold or delta column SHALL keep its present display. The `LineChart` series names SHALL stay the measures' aliases. The result rows, the query, the matching of a filter option, the sort order and every copied text SHALL NOT change.

#### Scenario: A bar with no value

- **WHEN** a bar chart of leads by owner has a row whose owner is `NULL` with 11 leads
- **THEN** the bar's label is `(empty)`, its tooltip text is `(empty)` and its accessible name is `(empty), 11`

#### Scenario: A text cell

- **WHEN** a `DataTable` text column has `null` or `""` in a row
- **THEN** the cell shows `(empty)`, while a `null` in a number column still shows the dash, and sorting by the text column keeps the row last

#### Scenario: Show all

- **WHEN** a bar chart is switched to its table with "Show all"
- **THEN** the dimension cell of that row reads `(empty)`

#### Scenario: A line chart

- **WHEN** a point of a line chart has no time bucket value
- **THEN** its x label, and the row in "Show as table", read `(empty)`, and the legend still lists the measure aliases

#### Scenario: A filter option

- **WHEN** a `Filter` widget's values include `NULL`
- **THEN** its option reads `(empty)` and choosing it keeps exactly the rows with no value

#### Scenario: The data stays

- **WHEN** the same widget is copied for AI or its query is described
- **THEN** the text is unchanged
