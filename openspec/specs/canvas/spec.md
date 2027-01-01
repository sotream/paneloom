# canvas Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Grid placement

The canvas SHALL render each widget as a `section` named by its `props.title` (`props.label` for a `Filter`), in rows: `layoutRows` of the stored layout, each drawn by `rowLines` at the canvas width, not the viewport width (`layout-rules`). The DOM order SHALL be the reading order of the rows at every width, so reading and tab order match what is drawn. Drawing SHALL NOT change the stored layout.

#### Scenario: Wide

- **GIVEN** the fixture `crm-overview` (`leads-total` and `leads-per-month` start at row 0, `leads-by-stage` and `recent-leads` at row 4) on a canvas of 1040 px
- **THEN** the first line holds "Leads total" and "Leads per month" in the proportion 3 to 9, both 336 px high; the second holds "Leads by stage" and "Recent leads" at 6 to 6, both 424 px high; and the DOM order is `leads-total`, `leads-per-month`, `leads-by-stage`, `recent-leads`

#### Scenario: Tablet and phone

- **GIVEN** the same dashboard on canvases of 800 px and 400 px
- **THEN** at 800 px "Leads total" and "Leads per month" share the first line at equal widths, both 336 px high, and the second row is one line; at 400 px every section is a line of its own; the order is unchanged

#### Scenario: Breakpoints by canvas width

- **WHEN** the canvas is 1040, 880 and 500 px wide
- **THEN** at 1040 and 880 px the rows are drawn side by side (four KPI cards in one line), and at 500 px every widget is a line of its own

#### Scenario: A 6×4 widget is 336 px high in every column mode

- **GIVEN** a row of two charts with `h` 4
- **WHEN** the canvas is 1040 px wide (one line), 610 px wide (two lines) and 500 px wide (one column)
- **THEN** each chart is 336 px high in each case, and its content does not make it taller

### Requirement: Progressive loading and widget states

After the canvas shows a dashboard it SHALL run the widgets with `POST /api/v1/dashboards/<id>/widgets/<widgetId>/run`, at most 4 at a time, in DOM order, and each widget SHALL show its own state: **loading** (a skeleton with `aria-busy="true"` and the text "Loading..." for assistive tech) until its call answers; **ready** (the component below); **empty** (`rowCount` 0: the text "No data for this widget."); **truncated** (`truncated` true: the note "Showing the first <rowCount> rows. The source has more." under the content); **error** (`role="alert"` with a sentence and a button "Retry" that runs that widget again: `query_timeout` "The query took too long."; `source_unreachable` "The data source could not be reached."; `query_rejected` "This query can't be run on the source as it is. Try editing the widget."; others "This widget could not load."); **slow** (a widget still loading after 3 seconds, by the injected clock, shows "Still running..." and a button "Cancel" that aborts its call and shows **cancelled**: "Cancelled." with "Retry"); **low confidence** (`confidence` below 0.6: a badge "Low confidence" whose description says "The model was unsure about this widget. Check the query before relying on it."). Other widgets SHALL be unaffected by one widget's state. Leaving the screen or replacing the dashboard SHALL abort the calls still running.

#### Scenario: Progressive

- **GIVEN** `RUN` answers `leads-total` at once and holds the other three
- **THEN** "Leads" shows its value while the other three show "Loading...", and they fill in as their calls answer

#### Scenario: Concurrency

- **GIVEN** `RUN` answers nothing for 6 widgets of a larger dashboard
- **THEN** at most 4 run calls are pending at any time, and the fifth starts when one answers

#### Scenario: Empty and truncated

- **GIVEN** `leads-by-stage` answers `rowCount` 0 and `recent-leads` answers 25 rows with `truncated` true
- **THEN** "No data for this widget." is in "Leads by stage" and "Showing the first 25 rows. The source has more." is in "Recent leads"

#### Scenario: Error and retry

- **GIVEN** `leads-total` answers `504` `query_timeout` then a good result
- **THEN** the alert "The query took too long." and "Retry" are in the widget only, and "Retry" calls the run again and shows the value

#### Scenario: Slow and cancel

- **GIVEN** a run that does not answer and a clock advanced by 3 seconds
- **THEN** "Still running..." and "Cancel" show; pressing "Cancel" aborts the request and shows "Cancelled." with "Retry"

#### Scenario: Low confidence

- **GIVEN** a widget with `confidence` 0.5
- **THEN** its section has the badge "Low confidence" with the description above; a widget at 0.6 has no badge

#### Scenario: Leaving aborts

- **WHEN** the user navigates away while two runs are pending
- **THEN** both requests were aborted

### Requirement: Components

`KpiCard` SHALL show the title and the value of the first measure column of the last row, formatted by `props.format` with English locale: `number` (`decimals` fraction digits when given, else up to 2), `percent` (the value is a fraction, shown times 100 with `%`), `currency` (as a number with the `unit` as prefix when given); `unit` is appended after a space for `number` and `percent`. `LineChart` SHALL draw one polyline per measure over the first dimension (x, in time order as returned), with axes, up to 5 ticks, a legend when `showLegend` is true or there are several measures, and the area under the line when the variant is `area`. `BarChart` SHALL draw bars of the measures per dimension value; variant `horizontal` swaps the axes, `stacked` stacks several measures; bars of different series are told apart by pattern as well as colour. `DataTable` SHALL show a `<table>` with the columns of `props.columns` (by alias, in that order) or all result columns, `pageSize` rows per page (default 10) with buttons "Previous page" and "Next page" and the text "Rows <a> to <b> of <n>". Every `LineChart` and `BarChart` SHALL have the button "Show as table" (and "Show as chart" to go back) that swaps the SVG for a `<table>` of the same data. The SVG SHALL have `role="img"` and an accessible name "<title>: <n> points" (line) or "<title>: <n> bars" (bar). Numbers in axes and tables use English grouping; dates from a `bucket` dimension are shown as `YYYY-MM-DD` (day, week, month, quarter, year buckets) or `YYYY-MM-DD HH:00` (hour). Text of a widget (title, values, labels) SHALL be rendered as text, never as HTML.

#### Scenario: KPI

- **THEN** the section "Leads" shows `30`

#### Scenario: Formats

- **GIVEN** `format` `percent` with value `0.425`, `number` with `decimals` 1 and value `1234.56`, `currency` with `unit` `EUR` and value `1200`
- **THEN** the values shown are `42.5%`, `1,234.6`, `EUR 1,200`

#### Scenario: Line chart

- **THEN** "Leads per month" has an element with `role="img"` named "Leads per month: 6 points", one polyline, and the button "Show as table" which shows a table with 6 rows and the columns `month`, `lead_count`

#### Scenario: Bar chart variants

- **GIVEN** `variant` `horizontal` and `stacked` in turn
- **THEN** the SVG is named "Leads by stage: 4 bars", and for `stacked` with two measures the bars of one category are stacked and have distinct patterns

#### Scenario: Table paging

- **THEN** "Recent leads" shows "Rows 1 to 10 of 25", "Next page" shows "Rows 11 to 20 of 25", then "Rows 21 to 25 of 25" with "Next page" disabled

#### Scenario: Text is text

- **GIVEN** a title `<img src=x onerror=alert(1)>` and a cell value of the same text
- **THEN** the DOM has no `img` element from them and the text is shown literally

### Requirement: Filters

A `Filter` widget SHALL show its `props.label` and a control by `props.control`: `select` (a `select` with the option "All" and the distinct values of its result's dimension), `multiselect` (checkboxes in a group labelled with the label), `date_range` (two date inputs "From" and "To"). Choosing a value SHALL narrow, in the browser, the rows of every target widget (its `props.targets`, or every other non-filter widget when omitted) whose result has a column with the alias of the filter's dimension: for `select` and `multiselect` rows whose value is among the chosen; for `date_range` rows whose value lies between the dates (inclusive, compared as `YYYY-MM-DD`). Targets without such a column are not changed. The filter SHALL show the text "Applies to <n> of <m> widgets" and, when a target's result was truncated, "Some targets show only part of the data." Widgets re-render from the narrowed rows.

#### Scenario: Select

- **GIVEN** `D` plus a `Filter` widget `stage-filter` (`control` `select`, query dimension `{ field: "stage", alias: "stage" }`, layout `{ col: 0, row: 7, w: 3, h: 1 }`, label "Stage"), a filter on the dimension alias `stage` and the widget `leads-by-stage` (a `stage` column) and `leads-total` (no such column)
- **WHEN** the user picks `won`
- **THEN** "Leads by stage" shows only the `won` row, "Leads" is unchanged, and the filter says "Applies to 1 of 2 widgets"

#### Scenario: Date range

- **GIVEN** a `date_range` on the alias `created` and `recent-leads`
- **WHEN** From and To are set
- **THEN** only the rows inside are in the table, boundaries included

#### Scenario: All resets

- **WHEN** "All" is chosen again
- **THEN** every target shows all its rows

### Requirement: Dashboard filters run on the server

The canvas SHALL NOT narrow fetched rows in the browser for a dashboard filter. When a filter's value changes it SHALL wait 300 ms after the last change, then re-run every non-`Filter` widget the filter targets (all of them when it has no `targets`), passing every current non-empty choice as `filters`, in layout order and at most 4 at a time, aborting a run of such a widget that is still in flight first. A widget a former run reported as skipped for that filter with `column_not_in_table` or `column_hidden` SHALL NOT be re-run for it, because those reasons do not depend on the value; a widget skipped with `type_mismatch` SHALL be re-run whenever the value changes, because that reason depends on the value. A `Filter` widget's own options SHALL come from its own run, which does not take filters. A widget whose last result lists a chosen filter as skipped with `column_not_in_table`, `column_hidden` or `type_mismatch` SHALL show "Not filtered by <label>" in its header (several: the labels in filter order, joined by ", ") through the `WidgetShell` filter note, while that filter has a value, with a tooltip of one reason per filter: "No <label> column in this table", "<label> is a <date|number|text|yes/no> here, the filter is a <list|date range>" and "<label> isn’t in this widget’s data" (U+2019), said for `column_hidden`, which the server sets only for a redacted column. A skip with `not_a_target` SHALL show nothing. The widget SHALL NOT be dimmed and the body SHALL NOT get a note line for it. "Applies to N of M widgets" SHALL count the targets whose last result has the filter in `applied`, and SHALL NOT show before a value is chosen. The choices SHALL stay view state (not saved, not stored). A failed re-run (`429`, timeout) SHALL show the widget's error state with Retry, never the old rows under the new filter; Retry SHALL use the current choices. A `multiselect` SHALL NOT offer the no-value option.

#### Scenario: A KPI follows the filter

- **WHEN** the person picks "Pro" in a plan filter and a KPI on the same table has no `plan` column in its result
- **THEN** after 300 ms the KPI is run with `filters: [{ filterId, value: "Pro" }]` and shows the filtered count, and the control says it applies to it

#### Scenario: A burst of changes

- **WHEN** the person changes the value three times within 300 ms
- **THEN** one batch of runs happens, with the last value

#### Scenario: A change while a run is in flight

- **WHEN** a widget's run is still in flight and the value changes again
- **THEN** that run is aborted and the widget is run again with the new value

#### Scenario: A widget the filter does not affect

- **WHEN** a widget's table has no column of the filter and the filter has a value
- **THEN** its header reads "<period> · Not filtered by <label>", a tooltip says "No <label> column in this table", it keeps its data and is not dimmed, and later changes of that filter do not re-run it

#### Scenario: Two filters

- **WHEN** two chosen filters, Stage and Owner, are both skipped for a widget
- **THEN** the header reads "· Not filtered by Stage, Owner" and the tooltip has two lines

#### Scenario: The value is cleared

- **WHEN** the filter's value is cleared
- **THEN** the note is gone

#### Scenario: A widget left out of the targets

- **WHEN** the filter's `targets` do not include a widget
- **THEN** the widget shows no note

#### Scenario: A value that does not fit the column

- **WHEN** a filter on a number column is skipped for a widget with `type_mismatch` for the value "abc" and the person then picks "20"
- **THEN** the widget is run again with "20" and the filter is applied and the note is gone

#### Scenario: A list on a date column

- **WHEN** a list filter "Stage" is skipped for a widget with `type_mismatch` and `columnType` "date"
- **THEN** the tooltip says "Stage is a date here, the filter is a list"

#### Scenario: The counts agree

- **WHEN** a filter targets 5 widgets and 3 of them show the note for it
- **THEN** the control says "Applies to 2 of 5 widgets"

#### Scenario: Rate limited

- **WHEN** a re-run answers `429`
- **THEN** that widget shows its error state with the rate-limit sentence and Retry, and the other widgets keep the data of their own successful runs

#### Scenario: A redacted column

- **WHEN** the filter's column is redacted for the widget's table (`column_hidden`) and the filter has a value
- **THEN** the header reads "<period> · Not filtered by <label>" and the tooltip says "<label> isn’t in this widget’s data"

#### Scenario: A column that exists but is not shown

- **WHEN** the filter's column is in the table but the widget's result does not list it, and it is not redacted
- **THEN** the filter is applied (listed in `applied`), the widget has no note, and the rows are narrowed by the server

### Requirement: A cancelled widget looks like the empty state

A widget whose run the person cancelled SHALL be drawn in the shell's `empty` state, centred, with the title "Query cancelled", the detail "You stopped it after <n> s." and "Retry" as the footer action, and no new shell state SHALL exist. `<n>` SHALL be the whole seconds the run had been going (rounded, at least 1); a widget cancelled before its run started SHALL read "You stopped it." Retry SHALL run the widget again. The cancelled widget SHALL NOT show rows of an earlier result, the table toggle or the filter note. Cancelling the refine form ("Edit with AI") SHALL abort that request only: the widget, its saved version and its data SHALL stay as they were and the card SHALL NOT show the cancelled state.

#### Scenario: Cancelled after four seconds

- **WHEN** a widget has been running for 4.2 s and the person chooses "Cancel query"
- **THEN** its body is centred with "Query cancelled" and "You stopped it after 4 s.", and its footer has "Retry"

#### Scenario: Cancelled at once

- **WHEN** the run is cancelled after 0.3 s
- **THEN** the detail reads "You stopped it after 1 s."

#### Scenario: Cancelled while queued

- **WHEN** a widget that has not started is cancelled
- **THEN** the detail reads "You stopped it."

#### Scenario: Retry

- **WHEN** the person chooses "Retry"
- **THEN** the widget runs again and shows the loading state

#### Scenario: A re-run that is cancelled

- **WHEN** a widget that had a result is run again for a changed filter and the person cancels it
- **THEN** it shows "Query cancelled" and not the earlier rows

#### Scenario: A refine that is cancelled

- **WHEN** the person chooses "Cancel" while "Applying the change..." shows in the refine form
- **THEN** the request is aborted, no version is saved, and the widget and its data are unchanged

### Requirement: Filters are drawn with the filter components

The canvas SHALL draw every `Filter` widget of a dashboard as a `FilterTrigger` with its `FilterPopover` inside one `FilterBar` above the grid, in layout order (row, then column), and the grid SHALL NOT draw them as cards. A `Filter` with `control: "select"` SHALL offer one value (sent to the server as a string, or `null` for the "(No <label>)" row, as today) and with `control: "multiselect"` several (sent as an array, with no "(No <label>)" row and no "Select all" for a `select`); a `Filter` with `control: "date_range"` SHALL keep its two date inputs, inside the bar. A choice SHALL be sent when "Apply" is pressed and the targets SHALL be re-run as before; the choices SHALL stay view state. Each trigger SHALL have an icon button "Edit <label> with AI" that opens the inspector for that widget. The bar's text "Applies to N of M widgets" SHALL count, over the filters that have a value, the widgets they target (M) and those the server applied at least one of them to (N), and SHALL NOT show while no filter has a value. "Reset" SHALL clear every choice and SHALL be disabled while none is chosen. A dashboard without a `Filter` widget SHALL have no bar. The "Not filtered by" mark SHALL stay as it is. No catalog, schema, API, server or prompt change.

#### Scenario: A multiselect

- **WHEN** a person opens the Plan filter (`multiselect`), checks Pro and Enterprise and presses "Apply"
- **THEN** the request carries `["Pro", "Enterprise"]` for that filter and the targets re-run

#### Scenario: A select

- **WHEN** the Owner filter is a `select` and the person chooses "ann"
- **THEN** the request carries the string "ann", and choosing "bob" replaces it

#### Scenario: The no-value row

- **WHEN** the person chooses "(No owner)" in a `select`
- **THEN** the request carries `null` for that filter

#### Scenario: Not offered for several values

- **WHEN** the filter is a `multiselect`
- **THEN** the popover has "Select all" and no "(No <label>)" row

#### Scenario: Applies to

- **WHEN** two filters have a value, and together they target three widgets and were applied to two
- **THEN** the bar reads "Applies to 2 of 3 widgets"

#### Scenario: Reset

- **WHEN** a person presses "Reset"
- **THEN** every filter is empty, the targets re-run without filters, and "Reset" is disabled

#### Scenario: The filters are not cards

- **WHEN** a dashboard has a Filter and four other widgets
- **THEN** the grid has the four widgets and the Filter is in the bar above, and its pencil opens its inspector

#### Scenario: A date range

- **WHEN** a Filter is a `date_range`
- **THEN** it keeps its two date inputs in the bar and its behaviour

### Requirement: The grid closes the rows a filter leaves

When the canvas draws the grid without the `Filter` widgets, it SHALL close every empty row: a row index that no drawn widget covers (`row` to `row + h - 1`), the rows that the `Filter` widgets alone occupied included, SHALL be dropped, and every remaining widget below it SHALL move up by the number of such rows above its own `row`. A row index that was already empty before SHALL close too, and a space beside a remaining widget (a `Filter` next to a KPI) SHALL stay as it is. The pass SHALL be one rule: every row that no drawn widget covers closes. This SHALL be done when drawing only: drawing SHALL NOT change the stored `layout` of any widget, and neither SHALL it change the validator, the pairing rule or what the inspector and "Undo" see. It applies to the `Filter` widgets that are still on the dashboard. When a `Filter` is removed by a version that is stored (chat Apply, see `chat-panel` "One conversation builds and edits"), the stored `layout` SHALL be closed by that removal, with every empty row closed as `chat-panel` "One conversation builds and edits" says, so the last `Filter` going leaves no band in the stored version either, and the canvas SHALL draw the stored result as it is. A version saved from a model answer is stored with every empty row closed (`generation-api`), so the pass changes a layout only for a dashboard stored before that. The `LayoutThumbnail` of the Dashboards page already follows the same rule (`app-navigation`), so the canvas and the thumbnail agree; export, share and the email report render no grid rows.

#### Scenario: A Filter alone in the first row

- **WHEN** a `Filter` at row 0, h 1, is the only widget in row 0 and a KPI starts at row 1
- **THEN** the grid starts with the KPI at its top, with no empty band, and the stored `row` of the KPI is still 1

#### Scenario: A Filter beside a KPI

- **WHEN** a `Filter` at col 9 and a KPI at col 0 are both in row 0 and a chart starts at row 2
- **THEN** the KPI keeps its place, the space where the Filter was stays empty, and the chart does not move

#### Scenario: A taller Filter

- **WHEN** a `Filter` at row 0 with h 2 is beside a KPI at row 0 with h 1, and a chart starts at row 2
- **THEN** row 1, which only the Filter covered, is dropped and the chart moves up by one

#### Scenario: A gap that was already there

- **WHEN** rows 4 and 5 hold no widget and no Filter, and a Filter alone in row 0 is removed
- **THEN** the two empty rows and the Filter's row are all closed when drawn, the stored `row` values stay

#### Scenario: Canvas and thumbnail agree

- **WHEN** a stored dashboard has empty rows 4 and 5 with a widget below them
- **THEN** the canvas and the `LayoutThumbnail` both draw the widgets below with no empty band, and the stored `row` values stay

#### Scenario: Stored layout

- **WHEN** the dashboard is saved after any edit
- **THEN** every widget, the Filters included, is saved with the `layout` it had

#### Scenario: The last Filter removed by Apply

- **WHEN** a removal that includes the only `Filter` is applied
- **THEN** the filter bar is gone, the rows only the `Filter` occupied are closed in the stored version, and the canvas draws no empty band

### Requirement: Single choice, value order and a cancelled filtered re-run

A `Filter` with `control: "select"` SHALL be drawn with the `FilterTrigger` and a `FilterMenu` (see `filter-controls`) and SHALL send the chosen string as soon as it is chosen, or `null` for the "(No <label>)" row and no filter for "All"; a `multiselect` SHALL keep the popover with "Apply". The values of both SHALL be in the order `filter-controls` gives. A widget re-run because a filter changed and then cancelled SHALL show "Query cancelled" and SHALL NOT show the rows of its earlier result. "Applies to N of M widgets" and "Reset" SHALL stay on the right of the bar.

#### Scenario: A select applies at once

- **WHEN** the person chooses "ann" in the Owner menu
- **THEN** the targets re-run with "ann" and no Apply is needed

#### Scenario: Cancelled under a new filter

- **WHEN** a widget re-runs because a filter changed and the person cancels its query
- **THEN** its body reads "Query cancelled" and no old rows are shown

#### Scenario: Alphabetical

- **WHEN** the Filter query returns "Pro", "Free", "Enterprise" in that order
- **THEN** the menu lists All, Enterprise, Free, Pro

### Requirement: Natural order of a bar chart is the same rule

A `BarChart` with `categoryOrder: "natural"` SHALL list its categories in the natural order of its dimension column (an enum column in its enum order; otherwise the rule of `filter-controls`), ascending, or descending when its `orderBy` is the category descending, instead of in the order the rows arrived in. A bar chart whose `orderBy` is its measure SHALL keep the order of the rows. "Natural order" in Sort by SHALL mean this order; its direction toggle SHALL reverse it. A category with no value SHALL be last in either direction.

#### Scenario: An enum category

- **WHEN** a bar chart is by an enum column new, qualified, won, lost with natural order
- **THEN** its bars read new, qualified, won, lost, and with the direction reversed lost, won, qualified, new

#### Scenario: A text category

- **WHEN** the categories are "Pro", "Free", "Enterprise" with natural order
- **THEN** the bars read Enterprise, Free, Pro

#### Scenario: By the measure

- **WHEN** the bar chart is sorted by its measure ascending
- **THEN** the bars keep the order of the rows and Sort by does not read "Natural order"

### Requirement: The date range filter on the canvas

A `Filter` with `control: "date_range"` SHALL be drawn in the `FilterBar` as a `DateRangeFilter` showing the Filter's label and, with no value, "Per widget" in `text-subtle`; the two date inputs SHALL be gone. A preset SHALL be resolved in the browser from the local calendar date and sent as `from` and `to`; "Per widget" SHALL send no value. The value SHALL be view state (not saved, not in the URL). The caption "Data covers" SHALL come from the Filter's run `dataBounds`. "Applies to N of M widgets" and "Reset" SHALL count and clear a date range as any filter. A widget the filter replaced the period of SHALL show the range in its header period, in its period-outside-data state and in its Query details Period row, from `applied[].period`, not from its stored query; a widget that was skipped SHALL show "Not filtered by <label>".

#### Scenario: Per widget

- **WHEN** no date value is chosen
- **THEN** the trigger reads "Per widget" and every widget keeps the period the AI chose

#### Scenario: Last 7 days

- **WHEN** a person chooses "Last 7 days" on 26 Mar 2026
- **THEN** the request carries `{ from: "2026-03-20", to: "2026-03-26" }`, the widgets with a period show "20 – 26 Mar 2026" in their header and the bar reads "Applies to N of M widgets"

#### Scenario: A range outside the data

- **WHEN** the range ends before the data starts
- **THEN** the widgets show the empty state "This period is outside the data" with the data's bounds

#### Scenario: A widget without a date

- **WHEN** a widget has no period and no column of the Filter's
- **THEN** its header says "Not filtered by <label>" and its data is unchanged

#### Scenario: Reset

- **WHEN** a person presses "Reset"
- **THEN** the date filter reads "Per widget" and the widgets return to their own periods

### Requirement: A KpiCard under a date range

While `comparison` is present, a `KpiCard` SHALL show as its value the measure over the whole range (`comparison.total`, or its one row when it has no time bucket), its delta SHALL compare that value with `comparison.previous.value` (the previous period of the same length, right before the range), and its sparkline SHALL stay the buckets inside the range. With no `previous.value` the delta SHALL read "No comparison". Without `comparison` the card SHALL show the last bucket and the bucket before it, as before.

#### Scenario: Last 30 days

- **WHEN** a card with a monthly bucket is shown under "Last 30 days"
- **THEN** its value is the total of those 30 days, its delta is against the 30 days before them and it does not read "No comparison"

#### Scenario: No previous

- **WHEN** the previous period has no rows
- **THEN** the card shows its value and "No comparison"

#### Scenario: Per widget

- **WHEN** the date filter reads "Per widget"
- **THEN** a card shows its last bucket and the one before, as before

### Requirement: What the canvas gives the widget header

For a `LineChart` or a `BarChart` with a result the canvas SHALL pass `tableToggle` with `table` (the widget's view state) and `chart` (the widget's component), so the header button names the action and shows the chart icon of the widget. It SHALL pass `inspectorId` (the id of the inspector panel, `INSPECTOR_PANEL_ID`) to the shell, and `editExpanded` and the bell's `expanded` true only while the inspector is open on that widget's Edit and Alerts tab, and `queryOpen` only on its Query tab. The inspector panel SHALL carry that id.

#### Scenario: A line chart

- **WHEN** a line chart's header is shown with the chart view
- **THEN** the button is named "Show as table" with the table icon; after it is pressed, "Show as chart" with the line icon

#### Scenario: The open tab

- **WHEN** the inspector is open on Query, then on Edit, then on Alerts for one widget
- **THEN** in turn only Show query, only Edit and only the bell have `aria-expanded="true"`, each with `aria-controls` equal to the panel's id, and the panel has that id

### Requirement: A widget says which column is the problem

When the run of a widget answers `422` `query_rejected` and the answer carries `problem` (`column_missing` or `column_type_changed`) and `column`, the widget SHALL NOT show the general sentence "This query can't be run on the source as it is. Try editing the widget." nor a code line (`E_QUERY_REJECTED`). It SHALL show, in the error state of the shell, a title and a text:

- `column_missing`: title "This column is missing", text `The source has no “<column>” column.`;
- `column_type_changed`: title "This column changed", text `“<column>” is now <received>, not <allowed>.` where `<received>` is the column's type now and `<allowed>` the type the widget needs (the first when several), both written as the replace dialog writes a type: `a number`, `text`, `a yes/no value`, `a date`, `a timestamp` ("“amount” is now text, not a number."; "“paid” is now a yes/no value, not text."). The text is the same for every type of source (designer's decision, #947, which replaces the longer text of #883).

The column name is written with curly quotes. The action SHALL be "Ask AI to fix" (see "Ask AI to fix a broken widget") in place of "Retry". A person who cannot edit the dashboard (a `viewer`, or a person with only `view` access to it) SHALL see the title and the text and no action. Every other `422` `query_rejected`, and every other error, SHALL look as before, with the general sentence, its code and its action.

#### Scenario: A column is missing

- **GIVEN** a widget that sums `delivery_days` and the source no longer has that column
- **WHEN** the widget runs
- **THEN** it shows the title "This column is missing", the text "The source has no “delivery_days” column.", the button "Ask AI to fix", no "Retry" and no code line

#### Scenario: A column changed type

- **GIVEN** a widget that sums `amount` on a CSV source where `amount` is now text
- **WHEN** the widget runs
- **THEN** it shows the title "This column changed" and the text "“amount” is now text, not a number.", and the text is the same for a PostgreSQL source

#### Scenario: Edit widget

- **WHEN** an editor presses "Ask AI to fix" on such a widget
- **THEN** the widget is selected, Ask AI is open with the request in its field, and the inspector does not open ("Ask AI to fix a broken widget")

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard with such a widget
- **THEN** the widget shows the title and the text and no button

#### Scenario: Another rejection

- **WHEN** a `422` `query_rejected` has no `problem`
- **THEN** the widget shows "This query can't be run on the source as it is. Try editing the widget." with `E_QUERY_REJECTED` and its action, as before

### Requirement: A link can open a dashboard at a widget

The address `#/dashboards/<id>?widget=<widgetId>` SHALL open the dashboard as `#/dashboards/<id>` does and, once the canvas shows it, scroll to that widget (`block: "nearest"`; no smooth scroll under reduced motion) and hold its `peek` for about 1 s, exactly as a click on a change row does (`chat-panel`, "A click on a row scrolls to its widget"): it SHALL NOT select the widget. A `widget` that is not on the dashboard SHALL be ignored (the dashboard opens at its top). The `widget` part SHALL be dropped from the address after the scroll, so that Back and a reload do not scroll again.

#### Scenario: A link scrolls and peeks

- **GIVEN** the widget "Revenue by category" is below the visible canvas
- **WHEN** the address `#/dashboards/<id>?widget=<widgetId>` is opened
- **THEN** the canvas scrolls to the widget, it shows the peek for about 1 s, it is not selected, and the address reads `#/dashboards/<id>`

#### Scenario: A widget that is gone

- **WHEN** the `widget` of the address is not a widget of the dashboard
- **THEN** the dashboard opens at its top, nothing peeks and no error shows

### Requirement: Ask AI to fix a broken widget

The footer action of an error widget that had "Edit widget" (a missing or changed column, `query_too_expensive`) SHALL be "Ask AI to fix", a `ghost` Button of size `s` with the `sparkles` icon, replacing "Edit widget" everywhere (designer's decision, #947, which replaces item 14 of #883 and the "Edit widget" of "A widget too expensive"). A person who cannot edit the dashboard SHALL NOT see it. Pressing it SHALL select the widget (the scope of Ask AI, as a click on it does), open Ask AI when it is collapsed (the sheet under 1024 px) and put one request in the message field, without sending it, by the type of the error:

- missing column: `The source has no “<column>” column. Use another column.`
- changed column: `The “<column>” column is now text. Use another column.` where "text" is replaced by the column's type now as `<received>` is written in "A widget says which column is the problem" (`a number`, `text`, `a yes/no value`, `a date`, `a timestamp`; "The “paid” column is now a yes/no value. Use another column.")
- too heavy: `This query is too heavy. Use a shorter period.`

The inspector SHALL NOT open and the icons in the widget's header stay. Every other error keeps "Retry" (now the ghost `s` button with `rotate-cw`); "Cancel query" and the buttons of empty widgets do not change. The request is put by the rules of "A request put in the field from a widget" of `chat-panel`.

#### Scenario: Missing column

- **GIVEN** an editor and a widget whose column `amount` is gone
- **WHEN** the person presses "Ask AI to fix"
- **THEN** the widget is selected, Ask AI is open, the field holds "The source has no “amount” column. Use another column.", nothing is sent, and the inspector is closed

#### Scenario: Changed column

- **WHEN** the button is pressed on a widget whose `amount` is now text
- **THEN** the field holds "The “amount” column is now text. Use another column."

#### Scenario: Too heavy

- **WHEN** the button is pressed on a widget refused with `query_too_expensive`
- **THEN** the field holds "This query is too heavy. Use a shorter period."

#### Scenario: Collapsed panel

- **GIVEN** Ask AI is collapsed
- **WHEN** the button is pressed
- **THEN** the panel opens (the sheet under 1024 px) with the request in its field

#### Scenario: A viewer and other errors

- **WHEN** a viewer opens such a dashboard
- **THEN** the widget shows its reason and no button
- **WHEN** a widget fails with `query_timeout`
- **THEN** its button is "Retry", ghost `s` with `rotate-cw`

#### Scenario: Buttons that stay

- **WHEN** a widget shows "Cancel query" or an empty-state button
- **THEN** the button is `secondary`, as before

### Requirement: A widget two rows high hides its error code

A widget whose height is 2 rows or less (`h` of 2 or less, 160 px with the tokens of this design system and `h` 2) SHALL NOT show the error code line (`E_QUERY_TIMEOUT`, `E_QUERY_TOO_EXPENSIVE` and the others) in its error state; it shows the reason and the footer action. A taller widget shows the code as before. The rule is by the widget's height in rows (`h`), not by a pixel value, so it holds whatever the row unit is. A column error has no code line at any height.

#### Scenario: Two rows

- **GIVEN** a KPI card with `h` 2 whose run times out
- **THEN** it shows the reason (at most two lines) and "Retry", and no `E_QUERY_TIMEOUT`

#### Scenario: Taller

- **GIVEN** the same widget with `h` 4
- **THEN** it shows `E_QUERY_TIMEOUT` as before

### Requirement: Moving a widget by hand

A person who can edit (`canEdit`) SHALL be able to move a widget with a mouse or a trackpad (`(hover: hover) and (pointer: fine)`) on a canvas of 600 px or more, by dragging its header anywhere except its buttons; a drag starts after the pointer has moved 4 px, so a click still selects. A widget in state `assembling`, a `Filter` and every widget of a viewer SHALL NOT move. While moving:

- the pointer carries a `WidgetDragChip` with the widget's title (`widget-shell` "The move grip, the drag chip and the resize handle");
- the widget's place stays as an empty box of its size on `surface-sunken`, radius `radius-widget`, with nothing in it;
- a 4 px `text-default` line shows where the widget will land: upright inside a row (before a widget or after the last), flat between two rows, above the first or below the last (a new row). A row of four other widgets shows no upright line. The line SHALL follow the place that the pointer is nearest to;
- Escape SHALL cancel: the widget goes back, nothing is saved. Releasing the pointer with no line shown (outside the canvas) SHALL also change nothing.

Dropping SHALL apply `moveWidget` (`layout-rules` "Moves and resizes"): within the same row the sizes stay; into another row both rows take the default widths and at least the default height; between rows the widget makes a new row of its own. The canvas SHALL draw the result at once and save it (see "A layout change is saved into the current version"). No widget's query SHALL run again for a move.

#### Scenario: Into the next row

- **GIVEN** an editor on a canvas of 1040 px with a row of three charts and a row with one table
- **WHEN** they drag the header of the second chart and drop it on the upright line after the table
- **THEN** the first row has two charts at 6 and 6, the second the table and the chart at 6 and 6, both rows keep at least their default height, and no widget runs its query

#### Scenario: The buttons are not a handle

- **WHEN** the pointer goes down on Show query or Edit in the header and moves
- **THEN** no drag starts

#### Scenario: Escape

- **WHEN** the person presses Escape while dragging
- **THEN** the widget is back where it was and no save is sent

#### Scenario: A full row

- **WHEN** the pointer passes over a row of four other widgets
- **THEN** no upright line is shown in it, and the flat lines above and below it still are

#### Scenario: A viewer or a touch screen

- **WHEN** the person is a viewer, or uses a touch screen only, or the canvas is 500 px wide
- **THEN** a drag on the header moves nothing and no grip is shown

### Requirement: Resizing a widget by hand

For a person who can edit, with a mouse or a trackpad, on a canvas of 600 px or more, the square in the bottom right corner of a widget (`widget-shell`) SHALL be shown on hover and while the widget is selected, and dragging it SHALL change the widget's width against its right neighbour and the height of its row, by `resizeWidget` (`layout-rules` "Moves and resizes"): steps of 1/12 of the row's width and of one row unit, a minimum width of 2/12 for a KPI card and 3/12 for the rest, a minimum height of 2 rows for a row of KPI cards and 3 for the rest (4 with a LineChart of several measures), and a maximum height of 8 rows. For the last widget of a row the corner changes the height only. The gaps SHALL work too: dragging the gutter between two widgets of a line changes their widths, and the gutter under a row changes its height; a double click on a gutter SHALL restore the default (the default widths of the row, or its default height). When a row is drawn in several lines, only its height can be changed: the corner changes the height only and the gutters between its widgets are not handles. The pointer SHALL show `ew-resize` over a width gutter, `ns-resize` over a height gutter and `nwse-resize` over the corner (`ns-resize` where the corner changes the height only). The rows SHALL follow the pointer while it moves; Escape SHALL cancel; releasing SHALL save. No query SHALL run again for a resize, and a widget whose body depends on its size (a bar chart's top rows, a table's rows) SHALL draw again for the new size from the result it has.

#### Scenario: Wider by the corner

- **GIVEN** a row of two charts at 6 and 6, `h` 4, on a canvas of 1040 px
- **WHEN** the editor drags the first chart's corner two columns to the right and one row down
- **THEN** the row is 8 and 4, 5 rows high, and is saved once on release

#### Scenario: The last widget

- **WHEN** the editor drags the corner of the last widget of a row sideways
- **THEN** the widths do not change; dragging it down changes the row's height

#### Scenario: A gap

- **WHEN** the editor drags the gutter between two KPI cards, and later double-clicks it
- **THEN** their widths change by whole columns, and the double click gives the row its default widths

#### Scenario: Limits

- **WHEN** the editor makes a KPI card narrower than 2 columns, a chart narrower than 3, a row of KPI cards lower than 2 rows, and a row higher than 8
- **THEN** each stops at its limit

#### Scenario: A row in two lines

- **WHEN** a row of four KPI cards is drawn in two lines on a canvas of 760 px
- **THEN** the gutters between the cards are not handles, the corner changes the row's height only, and the gutter under the row changes it too

### Requirement: Moving and resizing by keyboard

For a person who can edit, on a canvas of 600 px or more, the move grip of each widget SHALL be a button with the accessible name "Move <title>", in the tab order before the header's other buttons and shown while it has the focus. With the focus on it, Left and Right SHALL move the widget one place within its row (nothing at either end); Up SHALL move a widget that shares its row into a new row of its own just above, and a widget alone in its row to the end of the row above (a new row above that one when it has four); Down SHALL do the same towards the row below, at the start of that row. Each step applies `moveWidget`, keeps the focus on the grip, and is announced in a polite live region: "<title>: row <r>, place <p> of <n>.". The gutter between two widgets of a line and the gutter under each row SHALL be `role="separator"` elements in the tab order, after the widget they follow: a width separator has `aria-orientation="vertical"`, the accessible name "Width of <left title> and <right title>", `aria-valuenow` the left widget's `w`, `aria-valuemin` and `aria-valuemax` its bounds against the neighbour and `aria-valuetext` "<w> of 12 columns"; Left and Right change it by one column. A height separator has `aria-orientation="horizontal"`, the name "Height of row <r>", `aria-valuenow` the row's `h`, its bounds, and `aria-valuetext` "<h> rows"; Up and Down change it by one row. On a separator, Enter SHALL restore the default, as a double click does. A row drawn in several lines has no width separators. Keyboard changes are saved after 500 ms with no further key (one save for a series of steps).

#### Scenario: Moving with the arrows

- **GIVEN** a row of a KPI card and a chart, and a row of a table
- **WHEN** the editor focuses "Move Revenue" on the KPI card and presses Right, then Down, within 500 ms
- **THEN** the KPI card is after the chart, then alone in a new row between the two rows; the live region says "Revenue: row 2, place 1 of 1." and one save is sent

#### Scenario: A width separator

- **WHEN** the editor tabs to "Width of Revenue and Orders" and presses Right twice
- **THEN** its `aria-valuetext` goes from "6 of 12 columns" to "8 of 12 columns" and the widths change

#### Scenario: No handles for a viewer

- **WHEN** the person is a viewer
- **THEN** there is no "Move" button and no separator on the canvas

### Requirement: A layout change is saved into the current version

A move or a resize SHALL be saved with `PUT /api/v1/dashboards/:id/layout` (`dashboards-api` "Save the layout into the current version"): the layout of every widget written by `toLayout` from the rows as drawn, with the `version` and `layoutRevision` the canvas shows. It SHALL add no version: Version history shows no new row, and Undo of a chat turn and the widget's History are unchanged. Saves SHALL go one at a time, each with the `layoutRevision` of the answer before; a change made while a save is on its way is sent after it. On `409` `version_conflict` the canvas SHALL load the dashboard again, draw the stored layout and show the fixed sentence "The dashboard changed in the meantime, so your change was not saved. Try again." where the conflict sentence of a settings change shows. On any other failure the canvas SHALL go back to the last saved layout and show "The layout wasn’t saved. Try again.". The first move or resize of a dashboard stored before this change saves the whole layout in rows, which is the first time its stored layout changes.

#### Scenario: One save, no version

- **GIVEN** a dashboard at version 7, `layoutRevision` 0
- **WHEN** the editor moves a widget
- **THEN** one `PUT .../layout` is sent with `baseVersion` 7 and `layoutRevision` 0, the answer has `version` 7 and `layoutRevision` 1, and Version history has the same rows as before

#### Scenario: Two editors

- **GIVEN** two editors show the same dashboard at version 7, `layoutRevision` 0
- **WHEN** the first moves a widget and then the second resizes one
- **THEN** the first save is `200`, the second is `409`, the second editor sees the first editor's layout and the conflict sentence, and nothing of the second change is stored

#### Scenario: A failed save

- **WHEN** the save fails with a network error
- **THEN** the widgets go back to the last saved layout and "The layout wasn’t saved. Try again." shows

### Requirement: Widget content fits its row

Nothing in a widget SHALL be clipped or leave its box. The box keeps the height of "Grid placement" whatever the data; the content gives way, the row does not. The shell SHALL take the box's height, not its content's. A note is shown whole or, when it is cut, whole in its tooltip or popover, with at least `--layout-widget-padding` under the last note (a KPI 2 rows high: `kpi-card`). A taller widget only gives more room.

#### Scenario: A line chart with two notes

- **GIVEN** a `LineChart` 6 × 4 (336 px high) on a canvas of 1040 px with the notes "Last month is partial · data until 25 Mar" and "9 of 3,436 rows have no MRR, $"
- **THEN** the widget is 336 px high, the notes (28 px and 20 px, the geometry of #1106) are fully inside it with 20 px under the last one, the chart is 194 px high above them (body 336 − 2 − 56 − 8 − 20 = 250; 250 − 56 = 194), and the next line starts 16 px under the widget

#### Scenario: A table with two notes

- **GIVEN** a `DataTable` 12 × 5 (424 px high) with 40 rows, its own note "40 rows" and the data note "1,100 of 1,500 rows have no Amount, $"
- **THEN** the widget is 424 px high, the scroll area (body 424 − 86 = 338, less the 56 px of two notes: 282 px) holds every row under a sticky header and scrolls, with no "Show all", both notes are visible and whole below it, and scrolling to the last row moves neither note

#### Scenario: A KPI with a badge and two notes

- **GIVEN** a `KpiCard` 3 × 2 (160 px high) in `low_confidence` with the notes "9 of 3,436 rows have no Amount" and "Ticket no repeats: 400 rows, 380 distinct"
- **THEN** the widget is 160 px high, the note "Low confidence · <reason>" is under the change row, which ends with "+2 notes", no footer hint is drawn, no part of the card is outside its box, and the next line starts 16 px under it

#### Scenario: A narrow row

- **GIVEN** a canvas of 400 px, where every widget is a line of its own, and the three widgets above
- **THEN** each is as high as at 1040 px (336, 424 and 160 px), the same parts are fully inside, and no widget's box touches the next one (16 px between them)

#### Scenario: A narrow KPI

- **GIVEN** a `KpiCard` 3 × 2 at a canvas of 880 px with the inspector open (the card is about 207 px wide) and the same badge and notes
- **THEN** a note longer than two lines is cut with an ellipsis at the end, the card is still 160 px high, and the popover of "+2 notes" holds every note whole

#### Scenario: The data changes

- **WHEN** a filter changes a chart from no note to two notes, then to none
- **THEN** the widget's box, and the position of every other widget, do not change, and only the chart's height does

#### Scenario: Taller by hand

- **WHEN** the person makes the 6 × 4 chart of the first scenario 6 × 6 high
- **THEN** the chart gets the extra height, the notes keep their geometry and stay at the bottom, and nothing else moves

### Requirement: The canvas scrolls to what an answer changed

After a chat answer that added or changed widgets, the canvas SHALL scroll to the topmost of them other than a `Filter` (to the filter bar when only filters changed), no further than it takes, below the top bar. Removed widgets, undo and restoring a version SHALL NOT scroll. With reduced motion it SHALL jump.

#### Scenario: A new widget below the screen

- **WHEN** an answer adds a widget below the visible part of the dashboard
- **THEN** the canvas scrolls smoothly until the whole widget is in view

#### Scenario: Several widgets

- **WHEN** an answer changes two widgets and adds one at the bottom
- **THEN** the canvas scrolls to the topmost of the three, and all three are washed

#### Scenario: Reduced motion

- **GIVEN** reduced motion is on
- **WHEN** an answer adds a widget below the screen
- **THEN** the canvas jumps to it with no smooth scroll

### Requirement: The scroll after an answer does not take over

The canvas SHALL NOT scroll when the widget is already wholly in view, or when the person scrolled the page between sending the message and the answer. The scroll SHALL NOT select a widget, open the inspector or move the focus.

#### Scenario: Already in view

- **WHEN** an answer changes a widget that is wholly visible
- **THEN** the page does not scroll

#### Scenario: The person scrolled while the AI worked

- **GIVEN** the person scrolled the dashboard after sending the message
- **WHEN** the answer adds a widget below the screen
- **THEN** the page does not scroll

#### Scenario: Focus stays

- **WHEN** the canvas scrolls after an answer sent from the message field
- **THEN** the focus is still in the message field, no widget is selected and no scope chip appears

### Requirement: The size of a drawn line

A line's widgets SHALL sit side by side filling the canvas width, at the widths `rowLines` gives, with `--layout-gutter` between widgets and lines. They SHALL all be `h × --layout-row-unit + (h − 1) × --layout-gutter` high for the line's `h` and SHALL NOT grow with their content; the body fits that height. The row unit, gutter and widget padding come from the `--layout-*` tokens. Height depends on the canvas width only through the lines.

#### Scenario: Equal widths

- **WHEN** a line is drawn with equal widths
- **THEN** its widgets have the same width and the row's height

### Requirement: Resizing a row drawn equally

A row drawn in one line at equal widths SHALL keep its width handles and separators, and a resize SHALL change the stored `w` as before; the drawing stays equal until the new proportions give every widget its minimum width.

#### Scenario: Back to proportions

- **GIVEN** a row `[8, 4]` of charts drawn equally at 652 px
- **WHEN** the window widens so that 4 of 12 is 300 px or more
- **THEN** the row is drawn 8 to 4
