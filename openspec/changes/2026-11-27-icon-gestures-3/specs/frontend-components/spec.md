## MODIFIED Requirements

### Requirement: Show all switches a bar chart to a table

The "Show all" action of the note under a `BarChart` and the header's table button (`WidgetShell` `tableToggle`, first in the header actions, then a divider, then Show query and Edit; the same icon button as a `LineChart`'s) SHALL both switch the same widget to the design-system `DataTable` of every fetched row, with the columns of the run result (readable headers, cells formatted as the table formats cells by type), the note "All <n> rows" and no action: the note has no button, and the way back is the header toggle. The two SHALL share one state, owned by the widget frame as for a `LineChart` (`table`): "Show all" sets it and the header toggle clears it. The header button shows the action: "Show as table" with the table icon while the chart is shown, "Show as chart" with the bars icon (`chart-column`) while the table is shown; it has no `aria-pressed`. The button SHALL show for a `BarChart` whenever the widget has a result (also when the chart has no "Show all" note, because every row is already a bar: the table then lists the same rows). The state SHALL be view state of the widget: not saved, not sent, lost on reload. The expanded-bars state, its note "All <n> categories, largest first" and its action "Show top <k>" SHALL NOT exist. A `DataTable` widget keeps its own "Show all" and "Show fewer" and has no table button; a `KpiCard` has none.

#### Scenario: Show all

- **WHEN** a bar chart has 16 categories, the note says "Top 7 of 16 categories" and the user chooses "Show all"
- **THEN** a table of all fetched rows shows with the note "All 16 rows" and no action in it, and the header button is named "Show as chart"

#### Scenario: The header button

- **WHEN** the person presses the table button in the header of a bar chart
- **THEN** the same table of all fetched rows shows, the button is named "Show as chart" and has no `aria-pressed`, and the note has no action; pressing the button again restores the chart

#### Scenario: One state

- **WHEN** the person chose "Show all" and then presses the header toggle
- **THEN** the chart shows again

#### Scenario: A short bar chart

- **WHEN** a bar chart has 5 categories and so no "Show all"
- **THEN** the header still has the table button, and it shows the 5 rows as a table

#### Scenario: Back to the chart

- **WHEN** the person presses the header toggle, named "Show as chart"
- **THEN** the bar chart with its first note shows again and the header button is named "Show as table"

#### Scenario: Nothing is saved

- **WHEN** the dashboard is reloaded after "Show all"
- **THEN** the widget is a bar chart again and no request was sent for the switch

#### Scenario: Other widgets

- **WHEN** the widget is a KPI or a table
- **THEN** the header has no table button

#### Scenario: Readable headers

- **WHEN** a bar chart of `sum` of `amount` as `total_amount` by `lead_source` is shown as a table
- **THEN** the headers are "Lead source" and "Total amount"

### Requirement: One table mode for every chart

The table view of a `LineChart` ("Show as table") SHALL be the same table as a `BarChart`'s: the design-system `DataTable` of every fetched row at the full width of the widget, with the columns of the run result (the date column headed and written as for `chart-table-dates` and `designer-round-4`, one column per measure formatted by the chart's `yFormat` and right-aligned by its type), the note "All <n> rows" and no action: the way back to the chart is the header's toggle (named "Show as chart" while the table shows), which is the only way back. The table SHALL stay inside the widget's height and scroll inside it as the `DataTable` does, and the widget SHALL NOT grow. The note SHALL have no button. Both charts SHALL draw the table through one function.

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
