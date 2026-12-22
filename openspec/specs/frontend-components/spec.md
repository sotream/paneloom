# frontend-components Specification

## Purpose
TBD - created by archiving change swap-frontend-to-design-system. Update Purpose after archive.

## Requirements

### Requirement: Frontend uses the design-system components

The frontend SHALL render its buttons with the design-system `Button`, its widget frame with `WidgetShell` and the body of a KPI widget with the design-system `KpiCard`, its dialogs with the design-system `Dialog` and its inline messages with the design-system `Notice` (see `dialog-notice`), and SHALL load `@paneloom/design-system/styles.css` once at the app root. It SHALL keep its own components for forms, tables, charts and filters until the design system has them. `src/theme.css` SHALL NOT exist.

#### Scenario: A widget in each state

- **WHEN** a widget is loading, has failed, is empty or is ready
- **THEN** its frame is the `WidgetShell` in the matching state, and an error shows a code and a short message, never raw error text

#### Scenario: Keyboard

- **WHEN** a user tabs through a screen
- **THEN** every button shows the design-system focus ring and keeps its accessible name

#### Scenario: One main action

- **WHEN** a screen is rendered
- **THEN** it has at most one `primary` button, and a widget has none

#### Scenario: Dialogs and notices

- **WHEN** the frontend source is searched
- **THEN** `Dialog` and `Notice` are imported from the design system, and no dialog or notice markup of its own is left

### Requirement: The swap changes no behaviour

The swap SHALL NOT change routes, API calls, the dashboard description or the data a widget shows. Every existing frontend test SHALL keep its meaning; a test may change only the selector or the text it queries.

#### Scenario: Tests

- **WHEN** the frontend tests run after Part 2
- **THEN** they pass, and the diff of a test shows no weaker assertion

### Requirement: Provider-neutral failure text

The sentence shown when the model cannot be reached SHALL NOT name a model provider.

#### Scenario: A hosted model

- **WHEN** the model call fails with `provider_unreachable`
- **THEN** the sentence is "The model could not be reached. Check that the model server is running and its settings are correct." and contains no provider name

### Requirement: One primary button per layer

A screen SHALL show at most one `primary` button in each layer, the page and an open dialog being separate layers, and a button that opens a dialog SHALL be `secondary`. The sign-in screen SHALL show the identity-provider link as `primary` when that sign-in mode is on and then the token form's submit as `secondary`, and SHALL show the token form's submit as `primary` when it is the only mode.

#### Scenario: A dialog over a list

- **WHEN** the Sources screen shows its list and a dialog is open
- **THEN** the page has no `primary` button and the dialog has exactly one

#### Scenario: Sign-in with a provider

- **WHEN** the sign-in screen shows the identity-provider link and the token form
- **THEN** exactly one `primary` button is on screen, the link, and the token submit is `secondary`

### Requirement: Widget error codes

A widget that failed to run SHALL show a short code beside its sentence: `E_QUERY_TIMEOUT`, `E_SOURCE_UNREACHABLE`, `E_SOURCE_ERROR` or `E_QUERY_REJECTED` for the backend codes `query_timeout`, `source_unreachable`, `source_error` and `query_rejected`, `E_RATE_LIMITED` for a rate limit, and `E_UNKNOWN` for anything else, including a missing code. Raw error text SHALL NOT be shown.

#### Scenario: A known code

- **WHEN** the run fails with the backend code `query_timeout`
- **THEN** the widget shows `E_QUERY_TIMEOUT` and the sentence "The query took too long."

#### Scenario: A source error

- **WHEN** the run fails with the backend code `source_error`
- **THEN** the widget shows `E_SOURCE_ERROR` and the sentence "The data source returned an error. Ask an admin to check that its database user can read the tables.", and not "The data source could not be reached."

#### Scenario: An unknown failure

- **WHEN** the run fails with a code the list does not have, or with raw text
- **THEN** the widget shows `E_UNKNOWN` and a generic sentence, and the raw text is not on the page

### Requirement: KPI rows in time order

A KPI widget whose query has a dimension with a time bucket SHALL be read in time order, oldest first, regardless of the order the query returned: the last row is the current value, the row before it the previous value, and the numeric values in that order are the sparkline series. A KPI without a time dimension SHALL be read in the order returned.

#### Scenario: Newest first

- **WHEN** the query returns the months 2026-11, 2026-10 and 2026-09 in that order
- **THEN** the card shows the value of 2026-11, compares it with 2026-10, and the sparkline runs from 2026-09 to 2026-11

#### Scenario: No time dimension

- **WHEN** the query has no dimension with a bucket
- **THEN** the rows are read in the order returned

### Requirement: Polarity reaches the card

The frontend SHALL pass the widget's `polarity` to the design-system KPI card, and SHALL leave the change neutral when the widget has none.

#### Scenario: Favourable rise

- **WHEN** a KPI has `polarity` `higher_is_better` and the current value is higher than the previous one
- **THEN** the change is shown as favourable

#### Scenario: No polarity

- **WHEN** a KPI has no `polarity`
- **THEN** the change is shown as neutral

### Requirement: Neutral navigation links

Links in the main navigation SHALL use the default text colour; only the active tab SHALL carry the accent fill.

#### Scenario: Inactive and active tabs

- **WHEN** the main navigation is shown
- **THEN** the inactive links use `text-default` and the active tab uses `accent-fill` with `text-on-accent`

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

The widget SHALL start in the order of `props.sort`, or in the order returned when there is none. A click on a header SHALL sort every fetched row by that column (`nextSort`, `sortRows`), with missing values last in both directions, and SHALL show the first row of the new order. The widget SHALL give access to every fetched row in one scroll area under a sticky header ("The table body scrolls, the notes stay" of `data-table`), drawing only the rows in view ("A canvas table draws only the rows in view" of `data-table`); a sort SHALL change the order of the rows and SHALL NOT change the widths of the columns. It SHALL NOT cut the rows to those that fit and SHALL NOT offer "Show all" or "Show fewer". The note is "The note of a table".

#### Scenario: Sort by a header

- **WHEN** the user clicks the header "MRR, $" twice
- **THEN** the rows are first highest first, then lowest first, the header carries `aria-sort`, and the note names the sort

#### Scenario: Missing values

- **WHEN** a column is sorted in either direction and some rows have no value
- **THEN** those rows are last

#### Scenario: Rows cut

- **WHEN** 25 rows are fetched and 7 fit the scroll area
- **THEN** all 25 are reachable in the scroll area, the note says "25 rows" and there is no "Show all"

#### Scenario: Show all

- **WHEN** 13 rows are fetched and 6 fit
- **THEN** the table is a scroll region with a thin scrollbar and a fade over its bottom edge, and the note reads "13 rows" before, during and after scrolling to the last row

#### Scenario: A large result

- **WHEN** 10,000 rows are fetched
- **THEN** only the rows in view and a few above and below are in the page, the note reads "10,000 rows" at every scroll position, and a click on a header takes under 100 ms of main-thread work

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

### Requirement: An icon button with its own tooltip and the pin and undo icons

`IconButton` SHALL accept an optional `tooltip`; its tooltip text SHALL be `tooltip` when given and the `aria-label` otherwise, and its accessible name SHALL stay the `aria-label`. The design system SHALL export a filled pin (the Lucide `Pin` with `fill="currentColor"`), an outline pin and the Lucide `Undo2` as icons for `IconButton`, drawn from the bundled `lucide-react` (no asset is fetched at run time), with stories and tests in light and dark.

#### Scenario: A tooltip that differs from the name

- **WHEN** an `IconButton` has `aria-label` "Pin Title" and `tooltip` "Not pinned: AI can change this"
- **THEN** the button's name is "Pin Title" and the tooltip shows "Not pinned: AI can change this"

#### Scenario: No tooltip given

- **WHEN** `tooltip` is absent
- **THEN** the tooltip text is the `aria-label`, as before

### Requirement: A SegmentedControl

The design system SHALL provide a `SegmentedControl`: a `radiogroup` of 2 to 4 radio segments with one selected, a visible `label` that is also the group's accessible name, `value`, `onChange`, `options`, `disabled` and `hideLabel` (the label is not drawn, as when a `SettingsRow` label already names the control, and stays the accessible name). The group SHALL be 32 px high with one 1 px `border-control`, no fill, no inner padding and no gaps; the selected segment `accent-wash` with no border of its own, hover `surface-hover`. The arrow keys SHALL move and select, Home and End SHALL go to the ends, and the selected segment SHALL be the one tab stop. It SHALL use existing tokens in light and dark and have stories and tests.

#### Scenario: Keyboard

- **WHEN** focus is on the selected segment and Right is pressed
- **THEN** the next segment is selected and `onChange` is called with its value

Decision (designer, #528, 2026-12-07; Figma 253:1806): back to Figma, 32 px and one border. Why: it has the same height as the fields and selects next to it, and one border is calmer than two. Rejected: the filled track of 38 px with a bordered segment.

#### Scenario: Look

- **WHEN** a `SegmentedControl` is rendered
- **THEN** the group is 32 px high with a 1 px `border-control` and no fill, the segments touch with no padding or gap, the selected one is `accent-wash` with no border of its own, and a hovered one has `surface-hover`

#### Scenario: Hidden label

- **WHEN** it has `hideLabel` and `label` "Theme"
- **THEN** no label text is drawn and the group is still named "Theme"

#### Scenario: Name

- **WHEN** it has `label` "Which change is good"
- **THEN** the group is named "Which change is good" and each segment is a radio with its text

### Requirement: A ChoiceSource badge

The design system SHALL provide `ChoiceSource` with `who` (`ai` or `you`) and an optional `label`. It SHALL render a badge whose text is `label` when given, otherwise "AI" or "You"; `you` SHALL also draw a filled pin icon marked `aria-hidden`. It SHALL have no role and no `aria-label` of its own, its text being its accessible text. Its colours and sizes SHALL be token variables, the text SHALL meet 4.5:1 against its fill in light and dark, and a long label SHALL truncate with an ellipsis while the full text stays in its `title`.

#### Scenario: The two sources

- **WHEN** `who` is `ai` and then `you`
- **THEN** the first shows "AI" without an icon and the second shows a filled pin and "You"

#### Scenario: A custom label

- **WHEN** `who` is `you` and `label` is "Set by Ana"
- **THEN** the text is "Set by Ana" and the icon is still shown

#### Scenario: A long label

- **WHEN** the label is longer than the badge can show
- **THEN** it is cut with an ellipsis and the full text is in the `title`

### Requirement: Sort icons and a subtle empty-category style

The design system SHALL export `SortDescIcon` (Lucide `arrow-down-wide-narrow`) and `SortAscIcon` (`arrow-up-narrow-wide`), decorative and 16 px. `BarChartRow` SHALL accept `empty?: boolean`, and a row with it SHALL draw its category label in the `text-subtle` token, the bar staying series-1; `CellValue` SHALL accept `{ text, muted: true }`, and a cell with it SHALL draw its text in `text-subtle`. The design system's controls (`SegmentedControl` segments, `Button`, `IconButton`) and the Edit tab's fields SHALL show the ring of `:focus-visible` on an element that has `data-focus-ring`.

#### Scenario: An empty category bar

- **WHEN** a `BarChartRow` has `empty` true
- **THEN** its label uses the `text-subtle` colour and its bar uses series-1

#### Scenario: A muted cell

- **WHEN** a cell value is `{ text: "(No owner)", muted: true }`
- **THEN** the cell text uses the `text-subtle` colour

### Requirement: A tooltip with the exact value on the KPI value

`KpiCard` SHALL accept `valueTitle` (text). When it is given and differs from `value`, the value SHALL be wrapped in the design-system `Tooltip` showing that text, and SHALL take `tabIndex` 0 so that the tooltip is reachable from the keyboard (it shows at once on keyboard focus and Esc closes it); otherwise nothing SHALL change and there SHALL be no extra tab stop.

#### Scenario: A cut value

- **WHEN** `value` is "€1,344,500" and `valueTitle` is "€1,344,500.00"
- **THEN** hovering for 500 ms or focusing the value with the keyboard shows "€1,344,500.00", and Esc closes it

#### Scenario: Nothing to add

- **WHEN** `valueTitle` is absent or equal to `value`
- **THEN** the value is a plain paragraph with no tab stop

### Requirement: Line chart is the design-system component

The frontend's `LineChart` widget SHALL render the design-system `LineChart` with the measure columns of the run result as series (at most 4, in column order), the time dimension and its bucket for the X labels, `yFormat` and the source's currency for the Y ticks and the tooltip values, and the `partialBuckets` fact for the partial ends, and SHALL measure the widget body and pass its width and height. The frontend's own line chart, its series colours and dash patterns, and its legend SHALL be removed. "Show as table" SHALL be an icon button in the widget header, first, then a divider, then Show query and Edit (the `WidgetShell` `tableToggle`; the glyph is provisional until the designer draws it), on a `LineChart` only, with `aria-pressed` true while the table is shown; it is view state (not saved; in table view the chart is replaced by the table of the result's columns) and there is no text button above the chart. The design-system component's visually hidden table is the chart's own text alternative and is separate from it. The labels SHALL be chosen by series count, width and layout: one series none; two to four series end labels when the body is at least 560 px wide and the legend otherwise; the small size (4x3) SHALL be a widget of at most three rows (`layout.h <= 3`), or a body shorter than 110 px, and SHALL draw one series with two ticks per axis. `showLegend` SHALL stay accepted and SHALL change nothing; `variant: "area"` SHALL stay accepted and SHALL be drawn as a plain line. The frontend SHALL NOT set a threshold (the dashboard contract has none).

#### Scenario: One series

- **WHEN** a line chart has one measure
- **THEN** it has no legend and no end labels, even when `showLegend` is true

#### Scenario: Three series in a wide widget

- **WHEN** a line chart has three measures and its body is 568 px wide
- **THEN** it shows end labels, the plot 84 px narrower

#### Scenario: A 6x4 widget on the real canvas

- **WHEN** a widget 4 rows high has a chart body 676 px wide and 150 px high and three measures
- **THEN** it shows end labels and more than two ticks on each axis, not the small size

#### Scenario: Three series in a narrow widget

- **WHEN** the body is 360 px wide and 240 px high and the widget is 4 rows high
- **THEN** it shows the legend above the plot

#### Scenario: A saved 4x3 widget with several series (no longer valid for new ones)

- **WHEN** the widget is 3 rows high and the chart has three measures
- **THEN** it draws the first series with two ticks per axis and a note "Showing 1 of 3 series"

#### Scenario: More than four measures in stored data

- **WHEN** a stored dashboard's run result has six measure columns
- **THEN** four series are drawn and a note reads "Showing 4 of 6 series"

#### Scenario: The date labels

- **WHEN** the dimension has a day or week bucket
- **THEN** the X labels read like "12 Jan", never "2026-01-12"

#### Scenario: Show as table

- **WHEN** the person presses the table button in the header of a line chart
- **THEN** the chart is replaced by the table of the result's columns and the button is pressed; pressing it again restores the chart

#### Scenario: The area variant

- **WHEN** a line chart has `variant: "area"`
- **THEN** it is drawn as a plain line with nothing filled

#### Scenario: Other widgets

- **WHEN** the widget is a KPI, a bar chart or a table
- **THEN** the header has no table button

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

### Requirement: The date column of a weekly chart table is headed "Week of"

In the table view of a `LineChart` and of a `BarChart`, the header of a dimension column whose bucket is `week` SHALL read "Week of" and its cells SHALL stay as written by the chart tables ("1 Dec 2025"). The headers of other columns and other buckets SHALL stay the aliases of the result.

#### Scenario: A weekly line chart as a table

- **WHEN** a line chart with a week bucket shows as a table
- **THEN** the first column is headed "Week of" and its cells read like "1 Dec 2025"

#### Scenario: A monthly chart

- **WHEN** the bucket is month
- **THEN** the header is the alias of the column

### Requirement: One table mode for every chart

The table view of a `LineChart` ("Show as table") SHALL be the same table as a `BarChart`'s: the design-system `DataTable` of every fetched row at the full width of the widget, with the columns of the run result (the date column headed and written as for `chart-table-dates` and `designer-round-4`, one column per measure formatted by the chart's `yFormat` and right-aligned by its type), the note "All <n> rows" (while more rows follow below the view it reads "<k> of <n> rows", k being the rows in view) and no action: the way back to the chart is the header's toggle (named "Show as chart" while the table shows), which is the only way back. The table SHALL stay inside the widget's height and scroll inside it as the `DataTable` does, and the widget SHALL NOT grow. The note SHALL have no button. Both charts SHALL draw the table through one function.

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

### Requirement: A widget too expensive to run

A widget whose run fails with the backend code `query_too_expensive` (`422`) SHALL show the code `E_QUERY_TOO_EXPENSIVE` and a sentence built from the answer's `reason`, `estimated` and `limit` with the app's own number formatting, with the same words as the server's message: "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter." for `rows`, "This query is expected to be very heavy for the data source. Narrow the period or add a filter." for `cost`, with no number (a person cannot act on a cost figure; `rows` keeps its numbers). When `reason`, `estimated` or `limit` is missing or not a number, the sentence SHALL be "This query is too heavy to run. Narrow the period or add a filter." The widget SHALL be in its existing error state, and its footer action SHALL be "Ask AI to fix" (a `ghost` Button of size `s` with the `sparkles` icon, see `canvas` "Ask AI to fix a broken widget") instead of Retry, which selects the widget, opens Ask AI and puts "This query is too heavy. Use a shorter period." in its field without sending it; the code is hidden in a widget two rows high or less (`canvas`, "A widget two rows high hides its error code"); a person who cannot edit (a viewer) SHALL see the text only, with no button and no footer. Retry is not offered for this refusal (the same run would be refused again); nothing is retried by itself, and the sentence does not name a variable, a table or the plan. Raw server text SHALL NOT be shown. The table `Widget error codes` of `docs/ui.md` has the row.

#### Scenario: Rows

- **WHEN** the run fails with `422` `query_too_expensive`, `reason` `rows`, `estimated` 12000000, `limit` 5000000
- **THEN** the widget shows `E_QUERY_TOO_EXPENSIVE` and "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.", and an "Ask AI to fix" button and no Retry

#### Scenario: Cost

- **WHEN** the run fails with `reason` `cost`, `estimated` 1200000, `limit` 1000000
- **THEN** the sentence is "This query is expected to be very heavy for the data source. Narrow the period or add a filter." and contains no digit

#### Scenario: Edit widget and a viewer

- **GIVEN** the refused widget
- **WHEN** an editor presses "Ask AI to fix"
- **THEN** Ask AI opens with the request in its field, the inspector stays closed and no run is sent
- **WHEN** the person is a viewer
- **THEN** the widget shows the text and no button

#### Scenario: A filter

- **GIVEN** the refused widget on a dashboard with a date-range filter
- **WHEN** the range is narrowed
- **THEN** the widget runs with the range and shows its rows when the answer is `200`

#### Scenario: Incomplete answer

- **WHEN** the run fails with `query_too_expensive` and no `estimated`
- **THEN** the widget shows `E_QUERY_TOO_EXPENSIVE` and "This query is too heavy to run. Narrow the period or add a filter."

### Requirement: CountBadge

`CountBadge` SHALL take `count` (a whole number) and draw it as a badge: 16 px high, at least 16 px wide, `space-1` at its sides, rounded by half its height, `surface-inverse` fill, the number in `text-inverse`, `caption`, tabular figures. A count of 100 or more SHALL show "99+". A count of 0 or less SHALL render nothing. The badge SHALL be `aria-hidden` and SHALL keep its colours on hover, selection and focus of the control around it.

#### Scenario: Three and many

- **WHEN** `CountBadge` is rendered with 3 and with 140
- **THEN** it shows "3" and "99+", and is `aria-hidden`

#### Scenario: None

- **WHEN** `count` is 0
- **THEN** nothing is rendered

#### Scenario: Tokens

- **WHEN** the badge's rule is read
- **THEN** it uses `var(--color-surface-inverse)`, `var(--color-text-inverse)` and `var(--space-1)`, and no literal colour

### Requirement: NavItem count

`NavItem` SHALL take an optional `count` and `countLabel`. With `count` above 0 it SHALL draw a `CountBadge` `space-2` after the label, and the link's accessible name SHALL be the label, a comma and `countLabel` when it is given. With `count` 0 or absent the markup SHALL be as before this change. The item's height and padding SHALL not change.

#### Scenario: Three

- **WHEN** `<NavItem href="#/alerts" count={3} countLabel="3 need attention">Alerts</NavItem>` is rendered
- **THEN** the link shows "Alerts" and a badge "3", and its accessible name is "Alerts, 3 need attention"

#### Scenario: None

- **WHEN** `count` is 0 or absent
- **THEN** there is no badge and the markup is the same as without the prop

### Requirement: Source read failure texts

The shared source messages (`sourceErrors` of the frontend) SHALL have a sentence for `source_error` and for `query_timeout`, used wherever a failed read of a source shows a message (the sources screen, the Ask AI panel, the build screen): `source_error`: "The data source returned an error. Ask an admin to check that its database user can read the tables."; `query_timeout`: "The data source took too long to answer. Try again." The sentence of `source_unreachable` ("The data source could not be reached.") SHALL be shown only for that code. A code that has no sentence still shows the generic one.

#### Scenario: Permission error on the schema

- **WHEN** the schema read answers `502` `source_error`
- **THEN** the message is the `source_error` sentence, and nowhere does it say that the source could not be reached

#### Scenario: Timeout on the schema

- **WHEN** a read of the source answers `504` `query_timeout`
- **THEN** the message is "The data source took too long to answer. Try again."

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

The note of a `DataTable` widget and of the table of "Show all" of a bar chart SHALL describe the data: "<n> rows" (n grouped, "12,480"), the same at any scroll position, height or way of opening; then " · sorted by {label}, highest first" (or "lowest first") when a sort is set, and the hidden-columns suffix. When the result is cut at the row limit (`truncated`) it SHALL read "First <rowCount> rows". A `DataTable` widget hides no rows (it scrolls) and so has no "Show all" or "Show fewer"; its note is one of the stacked notes of the widget with the data notes ("The notes collapse into one line" of `line-chart`). There is no viewport counter.

#### Scenario: Ordinary

- **WHEN** 15 rows are fetched
- **THEN** the note reads "15 rows" at the default height, after the header toggle, and at any scroll position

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
