## MODIFIED Requirements

### Requirement: Show all switches a bar chart to a table

The "Show all" action of the note under a `BarChart` and the header's table button (`WidgetShell` `tableToggle`, first in the header actions, then a divider, then Show query and Edit; the same icon button as a `LineChart`'s) SHALL both switch the same widget to the design-system `DataTable` of every fetched row, with the columns of the run result (readable headers, cells formatted as the table formats cells by type), the note "All <n> rows" and the action "Show as chart". The two SHALL share one state, owned by the widget frame as for a `LineChart` (`table`): "Show all" sets it, "Show as chart" and the header button clear it. The header button shows the action: "Show as table" with the table icon while the chart is shown, "Show as chart" with the bars icon (`chart-column`) while the table is shown; it has no `aria-pressed`. The button SHALL show for a `BarChart` whenever the widget has a result (also when the chart has no "Show all" note, because every row is already a bar: the table then lists the same rows). The state SHALL be view state of the widget: not saved, not sent, lost on reload. The expanded-bars state, its note "All <n> categories, largest first" and its action "Show top <k>" SHALL NOT exist. A `DataTable` widget keeps its own "Show all" and "Show fewer" and has no table button; a `KpiCard` has none.

#### Scenario: Show all

- **WHEN** a bar chart has 16 categories, the note says "Top 7 of 16 categories" and the user chooses "Show all"
- **THEN** a table of all fetched rows shows with the note "All 16 rows" and the action "Show as chart", and the header button is named "Show as chart"

#### Scenario: The header button

- **WHEN** the person presses the table button in the header of a bar chart
- **THEN** the same table of all fetched rows shows, the button is named "Show as chart" and has no `aria-pressed`, and the "Show as chart" action is there; pressing the button again restores the chart

#### Scenario: One state

- **WHEN** the person chose "Show all" and then presses the header button
- **THEN** the chart shows again, and "Show as chart" does the same

#### Scenario: A short bar chart

- **WHEN** a bar chart has 5 categories and so no "Show all"
- **THEN** the header still has the table button, and it shows the 5 rows as a table

#### Scenario: Back to the chart

- **WHEN** the user chooses "Show as chart"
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
