## ADDED Requirements

### Requirement: Show all switches a bar chart to a table

The "Show all" action of the note under a `BarChart` SHALL switch the same widget to the design-system `DataTable` of every fetched row, with the columns of the run result (headers are the aliases, cells formatted as the table formats cells by type), the note "All <n> rows" and the action "Show as chart". "Show as chart" SHALL switch back. The state SHALL be view state of the widget: not saved, not sent, lost on reload. The expanded-bars state, its note "All <n> categories, largest first" and its action "Show top <k>" SHALL NOT exist. A `DataTable` widget keeps its own "Show all" and "Show fewer".

#### Scenario: Show all

- **WHEN** a bar chart has 16 categories, the note says "Top 7 of 16 categories" and the user chooses "Show all"
- **THEN** a table of all fetched rows shows with the note "All 16 rows" and the action "Show as chart"

#### Scenario: Back to the chart

- **WHEN** the user chooses "Show as chart"
- **THEN** the bar chart with its first note shows again

#### Scenario: Nothing is saved

- **WHEN** the dashboard is reloaded after "Show all"
- **THEN** the widget is a bar chart again and no request was sent for the switch
