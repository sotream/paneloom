## MODIFIED Requirements

### Requirement: Bar chart is the design-system component

A `BarChart` widget SHALL render the design-system `BarChart` and show only the rows that fit its body: no row reaches into the widget's padding. The widget SHALL measure its body as a `DataTable` widget does (a `ResizeObserver`), count rows with `visibleBarCount`, and format values with `yFormat`. The rows follow "Rows of a value-ordered bar chart" and "Rows of a natural-ordered bar chart", the note "The note of a bar chart". The frontend SHALL NOT draw its own bar chart.

#### Scenario: A 6×4 widget with more categories than fit

- **GIVEN** a summable `BarChart` widget 6 columns wide and 4 rows high, `top` unset, whose body measures 250 px
- **WHEN** its query returns 12 categories with different values
- **THEN** 6 rows and one "Other (6)" row are shown, the note says "Top 6 of 12 categories" with the share and "Show all", and the last row ends above the widget's 20 px bottom padding

#### Scenario: Everything fits

- **GIVEN** the same widget
- **WHEN** its query returns 8 categories
- **THEN** 8 rows are shown and there is no note

#### Scenario: Summable

- **WHEN** a summable widget has more categories than the rows that fit its body
- **THEN** the last row is "Other (M)" with the rest summed, the kept categories are the rows that fit less one (at most `top`), and the note offers "Show all"

#### Scenario: Not summable

- **GIVEN** the same widget, not summable
- **WHEN** its query returns 12 categories
- **THEN** 7 rows are shown, nothing is summed, and the note says "Top 7 of 12 categories" with "Show all"

#### Scenario: `top` is a maximum

- **GIVEN** the summable 6×4 widget with `top` 3
- **WHEN** its query returns 12 categories
- **THEN** 3 rows and "Other (9)" are shown

#### Scenario: A 6×3 widget

- **GIVEN** a summable widget 6 columns wide and 3 rows high, whose body measures 162 px
- **WHEN** its query returns 6 categories
- **THEN** 3 rows and "Other (3)" are shown with the note, and no row is cut by the frame

#### Scenario: Natural order

- **GIVEN** a `natural` widget whose body measures 250 px
- **WHEN** its query returns 12 categories
- **THEN** the first 7 rows in the order returned are shown, with the note "7 of 12 categories" and "Show all"

#### Scenario: The height is not known yet

- **WHEN** a summable widget with 16 categories and `top` unset renders before its body is measured
- **THEN** 7 rows and one "Other (9)" row are shown with a note

#### Scenario: Show all

- **WHEN** the user chooses "Show all"
- **THEN** the widget switches to the table of every fetched row ("Show all switches a bar chart to a table")

### Requirement: Table sort and rows that fit

The widget SHALL start in the order of `props.sort`, or in the order returned when there is none. A click on a header SHALL sort every fetched row by that column (`nextSort`, `sortRows`), with missing values last in both directions. The widget SHALL show as many rows as fit its body (`visibleRowCount`) and all rows while its height is unknown. The note is "The note of a table".

#### Scenario: Sort by a header

- **WHEN** the user clicks the header "MRR, $" twice
- **THEN** the rows are first highest first, then lowest first, the header carries `aria-sort`, and the note names the sort

#### Scenario: Missing values

- **WHEN** a column is sorted in either direction and some rows have no value
- **THEN** those rows are last

#### Scenario: Rows cut

- **WHEN** 25 rows are fetched and 7 fit
- **THEN** 7 are shown, the note says "25 rows" and offers "Show all"

#### Scenario: Show all

- **WHEN** 13 rows are fetched, 6 fit, and the person chooses "Show all"
- **THEN** the table is a scroll region with a thin scrollbar and a fade over its bottom edge, and the note reads "13 rows" before, during and after scrolling to the last row

### Requirement: Show all switches a bar chart to a table

The "Show all" action of a bar chart's note and the header's table button ("The header table button") SHALL both switch the widget to the design-system `DataTable` of every fetched row, with the columns of the run result (readable headers, cells formatted by type), the note of "The note of a table" and no action. They SHALL share one state of the widget frame (`table`), view state only: not saved, not sent, lost on reload. The expanded-bars state and its action "Show top <k>" SHALL NOT exist.

#### Scenario: Show all

- **WHEN** a bar chart has 16 categories, the note says "Top 7 of 16 categories" and the user chooses "Show all"
- **THEN** a table of all fetched rows shows with the note "16 rows" and no action in it, and the header button is named "Show as chart"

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

## ADDED Requirements

### Requirement: Rows of a value-ordered bar chart

With `n` categories, `limit` the widget's `top` and `height` the measured body height, a `value_desc` chart (the default) SHALL show every category with no note when `n` ≤ `limit` and `visibleBarCount(height, n)` is `n`. Otherwise it shows the rows that fit above a note, less one for a `summable` widget, at most `limit`, cut by `foldOther` (equal values by category, A to Z). Before the height is known it is cut to `top` (7 when unset). "Other" stays last at its true length.

#### Scenario: Other is the longest

- **WHEN** the rest sums to more than any kept category
- **THEN** the "Other" row is last and its bar is the longest, at its true length

#### Scenario: Equal values are cut by name

- **WHEN** 15 categories of value 1 are returned in any database order and 6 rows fit
- **THEN** the same 6 rows, first by category text, show on every run

### Requirement: Rows of a natural-ordered bar chart

A `natural` chart SHALL keep the rows in the order the query returned; `top` is not applied and nothing is folded. When `visibleBarCount(height, n)` is below `n`, the first that many rows show with the note "<shown> of <n> categories" and "Show all"; otherwise every row and no note. Before the height is known every row shows with no note.

#### Scenario: Not measured yet

- **WHEN** a `natural` widget with 12 categories renders before its body is measured
- **THEN** all 12 rows show with no note

### Requirement: The note of a bar chart

A note under a cut `value_desc` chart SHALL be "Top <kept> of <n> categories", then " · <share> of total" (summable measure, values finite and not below 0, total above 0; the shown categories without Other over all fetched ones, "A share of a total"), then " · <m> more tied at <v>" when the first category not kept equals the last kept (m: all not kept with that value; v: the bar's value text). When every value is equal it SHALL read "<n> categories, all at <v>" only. The action is "Show all".

#### Scenario: A share

- **GIVEN** a summable chart whose 6 kept categories make 40% of the total
- **WHEN** 15 categories are returned with different values
- **THEN** the note says "Top 6 of 15 categories · 40% of total"

#### Scenario: A tie at the cut

- **GIVEN** a summable chart where the 6th kept and the 9 not kept all have the value 5 and the kept 6 make 50% of the total
- **WHEN** 15 categories are returned
- **THEN** the note says "Top 6 of 15 categories · 50% of total · 9 more tied at 5"

#### Scenario: Not summable

- **WHEN** a chart that is not summable has 12 categories and 7 fit
- **THEN** the note says "Top 7 of 12 categories" with no share

#### Scenario: All equal

- **WHEN** 15 categories all have the value 1 and 6 rows fit
- **THEN** the note says "15 categories, all at 1" with "Show all"

#### Scenario: Tied only inside the kept

- **WHEN** the two categories at the cut have different values
- **THEN** the note has no "tied" part

### Requirement: The note of a table

The note of a `DataTable` widget and of the table of "Show all" SHALL describe the data: "<n> rows" (n grouped, "12,480"), the same at any scroll position, height or way of opening; then " · sorted by {label}, highest first" (or "lowest first") when a sort is set, and the hidden-columns suffix. When the result is cut at the row limit (`truncated`) it SHALL read "First <rowCount> rows". "Show all" and "Show fewer" stay where rows are hidden; there is no viewport counter.

#### Scenario: Ordinary

- **WHEN** 15 rows are fetched
- **THEN** the note reads "15 rows" at the default height, after "Show all", after the header toggle, and at any scroll position

#### Scenario: Sorted

- **WHEN** 15 rows are sorted by "MRR, $" highest first
- **THEN** the note reads "15 rows · sorted by MRR, $, highest first"

#### Scenario: Cut at the row limit

- **WHEN** the result has `truncated` true and `rowCount` 10000
- **THEN** the note reads "First 10,000 rows" and the line "Showing the first 10000 rows. The source has more." stays under the table

### Requirement: The header table button

The header button of a bar chart (`WidgetShell` `tableToggle`, first in the header actions, then a divider, then Show query and Edit; the same icon button as a `LineChart`'s) SHALL read "Show as table" with the table icon while the chart shows and "Show as chart" with the bars icon (`chart-column`) while the table shows, with no `aria-pressed`. It SHALL show whenever the widget has a result.

#### Scenario: Names

- **WHEN** a bar chart with a result is shown, then switched to its table
- **THEN** the button reads "Show as table" with the table icon, then "Show as chart" with the bars icon
