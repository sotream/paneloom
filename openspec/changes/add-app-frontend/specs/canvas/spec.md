## ADDED Requirements

Scenarios render the dashboard `D` through `#/build/d1`. Its widgets are `leads-total` (`KpiCard`, layout `{ col: 0, row: 0, w: 3, h: 2 }`), `leads-per-month` (`LineChart`, `{ 3, 0, 9, 4 }`), `leads-by-stage` (`BarChart`, `{ 0, 4, 6, 3 }`), `recent-leads` (`DataTable`, `{ 6, 4, 6, 4 }`). `RUN` answers, per widget: `leads-total` `{ columns: [{ alias: "lead_count", kind: "measure", type: "number" }], rows: [{ lead_count: 30 }], rowCount: 1, truncated: false, durationMs: 4, sql: "SELECT count(*) AS lead_count FROM crm.leads", params: [] }`; `leads-per-month` six rows `{ month: "2026-0N-01T00:00:00.000Z", lead_count }`; `leads-by-stage` four rows `{ stage, lead_count }`; `recent-leads` 25 rows `{ name, stage, created }`. `section(name)` is `getByRole("region", { name })`.

### Requirement: Grid placement

The canvas SHALL render each widget as a `section` with an accessible name equal to its `props.title` (or `props.label` for a `Filter`), placed in a CSS grid whose columns, row unit, gutter and padding come from the variables `--layout-columns`, `--layout-row-unit`, `--layout-gutter`, `--layout-widget-padding`. From 1024 px wide each widget is placed with `grid-column: <col+1> / span <w>` and `grid-row: <row+1> / span <h>`; from 640 to 1023 px the grid has 6 columns, each widget spans `ceil(w / 2)` columns (at most 6) and is placed in the order of `(row, col)` with automatic rows; below 640 px the grid has one column in the same order. The DOM order SHALL be the order of `(row, col)` at every width (so the reading and tab order match the layout).

#### Scenario: Wide

- **GIVEN** a matchMedia stub for 1280 px
- **THEN** the section "Leads per month" has the inline grid placement `grid-column: 4 / span 9` and `grid-row: 1 / span 4`, and the DOM order is `leads-total`, `leads-per-month`, `leads-by-stage`, `recent-leads`

#### Scenario: Tablet and phone

- **GIVEN** stubs for 800 px and for 400 px
- **THEN** at 800 px "Leads per month" spans `5` columns and `leads-total` spans `2`; at 400 px every section spans the one column; the order is unchanged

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
