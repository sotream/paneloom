## MODIFIED Requirements

### Requirement: Show all switches a bar chart to a table

The "Show all" action of the note under a `BarChart` and the header's "Show as table" button (`WidgetShell` `tableToggle`, first in the header actions, then a divider, then Show query and Edit; the same icon button as a `LineChart`'s) SHALL both switch the same widget to the design-system `DataTable` of every fetched row, with the columns of the run result (readable headers, cells formatted as the table formats cells by type), the note "All <n> rows" and the action "Show as chart". The two SHALL share one state, owned by the widget frame as for a `LineChart` (`table`): "Show all" sets it, "Show as chart" and the pressed button clear it, and the button SHALL have `aria-pressed` true while the table shows. The button SHALL show for a `BarChart` whenever the widget has a result (also when the chart has no "Show all" note, because every row is already a bar: the table then lists the same rows). The state SHALL be view state of the widget: not saved, not sent, lost on reload. The expanded-bars state, its note "All <n> categories, largest first" and its action "Show top <k>" SHALL NOT exist. A `DataTable` widget keeps its own "Show all" and "Show fewer" and has no table button; a `KpiCard` has none.

#### Scenario: Show all

- **WHEN** a bar chart has 16 categories, the note says "Top 7 of 16 categories" and the user chooses "Show all"
- **THEN** a table of all fetched rows shows with the note "All 16 rows" and the action "Show as chart", and the header button is pressed

#### Scenario: The header button

- **WHEN** the person presses the table button in the header of a bar chart
- **THEN** the same table of all fetched rows shows, the button is pressed, and the "Show as chart" action is there; pressing the button again restores the chart

#### Scenario: One state

- **WHEN** the person chose "Show all" and then presses the pressed header button
- **THEN** the chart shows again, and "Show as chart" does the same

#### Scenario: A short bar chart

- **WHEN** a bar chart has 5 categories and so no "Show all"
- **THEN** the header still has the table button, and it shows the 5 rows as a table

#### Scenario: Back to the chart

- **WHEN** the user chooses "Show as chart"
- **THEN** the bar chart with its first note shows again and the button is not pressed

#### Scenario: Nothing is saved

- **WHEN** the dashboard is reloaded after "Show all"
- **THEN** the widget is a bar chart again and no request was sent for the switch

#### Scenario: Other widgets

- **WHEN** the widget is a KPI or a table
- **THEN** the header has no table button

#### Scenario: Readable headers

- **WHEN** a bar chart of `sum` of `amount` as `total_amount` by `lead_source` is shown as a table
- **THEN** the headers are "Lead source" and "Total amount"

### Requirement: A category with no value has a visible label

The frontend SHALL show a category whose value is `null`, `undefined`, an empty string or only whitespace as the text `(empty)` (the constant `EMPTY_CATEGORY` in `messages.ts`): as the `BarChart` category label, which makes its tooltip and accessible name read the same; in the text cells of a `DataTable` and in the dimension columns of the "Show all" table of a bar chart; as the x label of a `LineChart` point and of its table view; and as the option text of a `Filter` widget. A table cell of a number, currency, percent, date, threshold or delta column SHALL keep its present display. The `LineChart` series names SHALL be readable names. The result rows, the query, the matching of a filter option, the sort order and every copied text SHALL NOT change.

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
- **THEN** its x label, and the row in "Show as table", read `(empty)`, and the legend still lists the measures by their readable names

#### Scenario: A filter option

- **WHEN** a `Filter` widget's values include `NULL`
- **THEN** its option reads `(empty)` and choosing it keeps exactly the rows with no value

#### Scenario: The data stays

- **WHEN** the same widget is copied for AI or its query is described
- **THEN** the text is unchanged
