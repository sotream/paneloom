# layout-rules Specification

## Purpose
TBD - created by archiving change add-catalog-and-validator. Update Purpose after archive.

## Requirements

### Requirement: Layout constants

`layoutRules` (exported by `@paneloom/catalog`, deeply frozen) SHALL equal `{ columns: 12, rowUnitPx: 72, gutterPx: 16, widgetPaddingPx: 20, maxRows: 200, maxWidgets: 24, pairings: [...] }`, and `columns`, `rowUnitPx`, `gutterPx`, `widgetPaddingPx` SHALL be the values of the tokens `layout.columns`, `layout.row-unit`, `layout.gutter`, `layout.widget-padding` in `packages/catalog/tokens/tokens.json` (the `px` suffix removed).

#### Scenario: Values

- **WHEN** `layoutRules` is read
- **THEN** `columns` is `12`, `rowUnitPx` `72`, `gutterPx` `16`, `widgetPaddingPx` `20`, `maxRows` `200`, `maxWidgets` `24`

#### Scenario: In step with the tokens

- **WHEN** `tokens.json` is read and `layoutRules` is compared
- **THEN** the four values are equal

#### Scenario: Frozen

- **WHEN** `Object.isFrozen(layoutRules)` and `Object.isFrozen(layoutRules.pairings)` are evaluated
- **THEN** both are `true`

### Requirement: Grid bounds

A widget occupies the columns `col` to `col + w - 1` and the rows `row` to `row + h - 1`. `col + w` SHALL be at most `layoutRules.columns`, and `row + h` at most `layoutRules.maxRows`. Violations SHALL be reported by the validator at path `<widget>/layout` (see `dashboard-validation`) with the code `layout_out_of_bounds`, `expected` equal to the limit (`12` for columns, `200` for rows) and `received` equal to the offending sum.

#### Scenario: Right edge

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/layout/col` set to `4` (so `col + w` is `13`)
- **WHEN** `validateDashboard` is called
- **THEN** `errors` has exactly one issue: `{ code: "layout_out_of_bounds", path: "/widgets/1/layout", expected: 12, received: 13 }` (plus the fields `widgetIndex` `1` and `widgetId` `"leads-per-month"`)

#### Scenario: Exactly at the edge

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/layout/col` set to `3` (`col + w` is `12`)
- **WHEN** `validateDashboard` is called
- **THEN** the result is `ok`

#### Scenario: Bottom edge

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/3/layout/row` set to `199` and `h` `4`
- **WHEN** `validateDashboard` is called
- **THEN** the result contains `{ code: "layout_out_of_bounds", path: "/widgets/3/layout", expected: 200, received: 203 }`

### Requirement: Sizes per component

A widget's `w` and `h` SHALL be within the bounds of its component. For a `Filter` they are `catalog.Filter.size.min` and `size.max`, as before. For the widgets of the rows (`KpiCard`, `LineChart`, `BarChart`, `DataTable`) they are the row bounds of `rowRules` ("Row rules"): `w` from `rowRules.minW[component]` to `12`, `h` from `rowRules.minH[component]` to `rowRules.maxH` (`8`), except that a `DataTable` SHALL be valid up to `h` `12`, so a table stored before this change still saves (a person can make it lower, never higher than 8, see `canvas` "Resizing a widget by hand"). `catalog[component].size` and `catalog.v2.json` SHALL stay as they are (a public, versioned file; the table's maximum height of 12 must not shrink there); the validator and the catalog description of the prompt use the row bounds instead (`prompt-builder` "The catalog description"). A violation of the minimum SHALL be reported as `layout_too_small` at `<widget>/layout` with `expected` `{ "minW": <n>, "minH": <n> }` and `received` `{ "w": <n>, "h": <n> }`; of the maximum as `layout_too_large` with `expected` `{ "maxW": <n>, "maxH": <n> }` and the same `received`. A widget can have both issues.

#### Scenario: Too narrow

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/w` set to `1`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` has exactly one issue: `{ code: "layout_too_small", path: "/widgets/0/layout", expected: { minW: 2, minH: 2 }, received: { w: 1, h: 2 } }`

#### Scenario: Too large

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/h` set to `9`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "layout_too_large", path: "/widgets/0/layout", expected: { maxW: 12, maxH: 8 }, received: { w: 3, h: 9 } }`; with `h` `4` (a KPI card as high as a chart beside it) there is no size issue

#### Scenario: Both minimum and maximum

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout` set to `{ "col": 0, "row": 0, "w": 1, "h": 9 }`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains both a `layout_too_small` and a `layout_too_large` issue at `/widgets/0/layout`

#### Scenario: Sizes at the limits

- **WHEN** a `Filter` widget has `w` `2`, `h` `1`, and another has `w` `6`, `h` `2`, each on a free area of the grid; and a `LineChart` has `w` `3`, `h` `3` and a `DataTable` `w` `12`, `h` `12`
- **THEN** none produces a size issue, and a `LineChart` with `h` `9` is `layout_too_large` with `expected` `{ maxW: 12, maxH: 8 }`

### Requirement: No overlap

No two widgets SHALL share a grid cell. When widget `j` overlaps an earlier widget `i` (`i < j`), the validator SHALL report one `layout_overlap` issue at `/widgets/j/layout` with `received` `{ "overlapsWith": "<id of widget i>" }`. If widget `j` overlaps several earlier widgets, one issue per earlier widget is reported. Widgets that only touch along an edge do not overlap.

#### Scenario: Overlap

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` has exactly one issue: `{ code: "layout_overlap", path: "/widgets/2/layout", received: { overlapsWith: "leads-per-month" } }`

#### Scenario: Edge contact is fine

- **WHEN** `EXAMPLE_DASHBOARD` is validated (its widgets touch along edges, for example `leads-by-stage` and `recent-leads` at column 6)
- **THEN** there is no `layout_overlap` issue

#### Scenario: Multiple overlaps

- **GIVEN** two widgets that both cover a third, later widget's cells
- **WHEN** `validateDashboard` is called
- **THEN** two `layout_overlap` issues are reported at the same path with different `overlapsWith` values

### Requirement: Pairings

`layoutRules.pairings` SHALL be a list of named rules, each `{ name, description }`. Version 1 has one: `{ name: "filter-above-targets", description: <non-empty text> }`. The validator SHALL enforce it: a `Filter` widget's `layout.row` SHALL be at most the `layout.row` of every widget it targets. Targets are `props.targets` when present, otherwise every widget in the dashboard that is not a `Filter`. A violation SHALL be reported as `pairing` at `/widgets/<index of the Filter>/layout/row` with `expected` equal to the smallest target row and `received` equal to the Filter's row.

#### Scenario: Filter below its targets

- **GIVEN** `EXAMPLE_DASHBOARD` plus a `Filter` widget `stage-filter` appended as widget 4, with `props` `{ "label": "Stage", "control": "select" }`, `query` `{ "source": "crm", "table": "leads", "measures": [], "dimensions": [{ "field": "stage", "alias": "stage" }], "filters": [], "orderBy": [], "limit": 50 }`, `layout` `{ "col": 0, "row": 8, "w": 3, "h": 1 }` and `confidence` `0.7`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` has exactly one issue: `{ code: "pairing", path: "/widgets/4/layout/row", expected: 0, received: 8 }`

#### Scenario: Filter above its targets

- **GIVEN** the same `stage-filter` with `layout` `{ "col": 0, "row": 0, "w": 3, "h": 1 }`, and `/widgets/0/layout` of `leads-total` changed to `{ "col": 0, "row": 1, "w": 3, "h": 2 }`
- **WHEN** `validateDashboard` is called
- **THEN** the result is `ok`

#### Scenario: Explicit targets limit the comparison

- **GIVEN** the same `stage-filter` with `layout` `{ "col": 0, "row": 3, "w": 3, "h": 1 }` and `props.targets` `["recent-leads"]` (whose row is `4`)
- **WHEN** `validateDashboard` is called
- **THEN** the result is `ok`; and without `props.targets` the same dashboard has exactly one issue `{ code: "pairing", path: "/widgets/4/layout/row", expected: 0, received: 3 }`

#### Scenario: Rule is listed

- **WHEN** `layoutRules.pairings` is read
- **THEN** it contains an item with `name` `filter-above-targets` and a non-empty `description`

### Requirement: A LineChart with several measures needs four rows

A `LineChart` whose query has more than one measure SHALL have `layout.h` of at least 4, because a widget of at most three rows is drawn at the small size, which shows one series. A violation SHALL be reported as `layout_too_small` at `<widget>/layout` with `expected` `{ "minW": <n>, "minH": 4 }` and `received` `{ "w": <n>, "h": <n> }`, `minW` being the catalog's minimum width, and the message SHALL say that a LineChart with several measures needs at least 4 rows. A LineChart with one measure SHALL not be affected.

#### Scenario: Three measures in 4x3

- **GIVEN** a LineChart with three measures and `layout` `{ w: 4, h: 3 }`
- **WHEN** the widget is validated
- **THEN** `errors` has `{ code: "layout_too_small", path: "<widget>/layout", expected: { minW: 4, minH: 4 }, received: { w: 4, h: 3 } }`

#### Scenario: Three measures in 6x4

- **GIVEN** the same chart with `layout` `{ w: 6, h: 4 }`
- **WHEN** the widget is validated
- **THEN** there is no layout issue

#### Scenario: One measure in 4x3

- **GIVEN** a LineChart with one measure and `layout` `{ w: 4, h: 3 }`
- **WHEN** the widget is validated
- **THEN** there is no layout issue

### Requirement: Row rules

`rowRules` (exported by `@paneloom/catalog`, deeply frozen) SHALL hold the constants of the rows: `maxPerRow` `4`; `kpiShareW` `3` (the width of a KPI card in a row with other types); `defaultH` `{ KpiCard: 2, LineChart: 4, BarChart: 4, DataTable: 5 }`; `minW` `{ KpiCard: 2, LineChart: 3, BarChart: 3, DataTable: 3 }`; `minH` `{ KpiCard: 2, LineChart: 3, BarChart: 3, DataTable: 3 }`; `maxH` `8`; `minWidthPx` `{ KpiCard: 200, LineChart: 300, BarChart: 300, DataTable: 320 }`; `rowsFromPx` `600` (below this canvas width there is one column); `longLine` `{ lines: 3, points: 90 }`. A `LineChart` whose query has more than one measure SHALL have a minimum height of `4` wherever these rules use `minH` ("A LineChart with several measures needs four rows" stays). `rowRules` SHALL NOT be part of `catalog.v2.json`; the catalog description of the prompt reads its sizes from `rowRules` (`prompt-builder` "The catalog description"). A row of `h` rows is `h × 72 + (h − 1) × 16` px high: a KPI row is 160 px, a chart row 336 px, a table row 424 px, the most 688 px.

#### Scenario: Values

- **WHEN** `rowRules` is read
- **THEN** it has the values above and `Object.isFrozen(rowRules)` and `Object.isFrozen(rowRules.minWidthPx)` are `true`

#### Scenario: The prompt and the validator agree

- **WHEN** the size of each row component in the catalog description of the prompt is compared with `rowRules`
- **THEN** they are equal (`2x2 to 12x8` for `KpiCard`, `3x3 to 12x8` for the others), and `catalog.v2.json` is unchanged

### Requirement: Rows of a layout

`layoutRows(widgets)` (pure, exported by `@paneloom/catalog`) SHALL read a stored layout as rows, the same way for every dashboard, old or new:

1. The widgets other than `Filter` are taken in the order of `(layout.row, layout.col)`, ties in document order. This order is kept by every step below.
2. Consecutive widgets with the same `layout.row` form a row.
3. A row of more than `maxPerRow` widgets SHALL be split into `ceil(n / 4)` rows, as evenly as possible, the earlier rows taking the extra one (5 is 3 + 2, 6 is 3 + 3, 7 is 4 + 3, 9 is 3 + 3 + 3).
4. A row that was not split, whose `w` add up to `12`, whose `h` are all equal, and whose every widget is within its row bounds (`minW`, `minH`, `maxH`; a `DataTable` up to `12`) SHALL keep its widths and its height.
5. Any other row SHALL get the default sizes: the default widths ("Default sizes") and the default height, the largest `defaultH` of its types (at least the largest minimum of its widgets).

Each row is `{ ids, w, h }` (`w` in twelfths, adding up to 12). An empty row index cannot appear (rows follow one another), so the rows a `Filter` leaves and every other empty row close by construction. Reading SHALL NOT change the stored layout: a stored version is rewritten only by a save (`toLayout`, below).

`toLayout(rows, filters)` (pure, exported) SHALL write rows back into `{ col, row, w, h }`: the `Filter` widgets first, in their document order, with their own `w` and `h`, left to right from row 0, starting a new band line when the next would pass column 12; then the rows in order, each starting at the row after the band and the rows above it, `col` the sum of the widths before it, `w` its width and `h` the row's height. The result SHALL pass every layout check of the validator (bounds, sizes, no overlap, the pairing rule). `toLayout(layoutRows(ws))` of a layout already in this form SHALL equal it.

#### Scenario: A row as stored

- **GIVEN** four KPI cards at row 0 with `w` 3 and `h` 2 each, and two charts at row 2 with `w` 6 and `h` 4
- **WHEN** `layoutRows` is called
- **THEN** there are two rows, `{ w: [3, 3, 3, 3], h: 2 }` and `{ w: [6, 6], h: 4 }`

#### Scenario: A row the model sized

- **GIVEN** a KPI card `{ col: 0, row: 0, w: 3, h: 2 }` and a line chart `{ col: 3, row: 0, w: 9, h: 3 }`
- **WHEN** `layoutRows` is called
- **THEN** there is one row with the default sizes, `{ w: [3, 9], h: 4 }`

#### Scenario: Five in a row

- **GIVEN** five KPI cards that all start at row 0
- **WHEN** `layoutRows` is called
- **THEN** there are two rows, of three and of two cards, in the stored order, with `w` `[4, 4, 4]` and `[6, 6]` and `h` 2

#### Scenario: A gap and a Filter

- **GIVEN** a `Filter` alone at row 0, a KPI card at row 1 and a chart at row 6 with nothing in rows 3 to 5
- **WHEN** the rows are read and written back with `toLayout`
- **THEN** the Filter is at row 0, the KPI row starts at row 1 and the chart row right after it, with no empty row

#### Scenario: Written back

- **WHEN** `toLayout(layoutRows(ws))` is computed for any layout of the fixtures
- **THEN** `validateDashboard` reports no `layout_*` and no `pairing` issue for it

### Requirement: Default sizes

The default widths of a row of `n` widgets SHALL be: when the row holds both KPI cards and other types, each KPI card `kpiShareW` (3) and the other widgets share the rest; otherwise all `n` share 12. To share `S` columns among `m` widgets, each gets `floor(S / m)` and the first `S mod m` of them, in order, get one more. The default height of a row SHALL be the largest `defaultH` of its types: 2 for KPI cards only (160 px), 4 with a chart, 5 with a table, whatever the data. A default width is never below `minW` (a mixed row has at most three KPI cards, and `12 − 3k` columns are enough for the `4 − k` others).

#### Scenario: Shares

- **WHEN** the default widths are computed for one widget, 2 charts, 3 charts, 4 KPI cards, a KPI card with 2 charts, a KPI card with 3 tables, and 2 KPI cards with a chart
- **THEN** they are `[12]`, `[6, 6]`, `[4, 4, 4]`, `[3, 3, 3, 3]`, `[3, 5, 4]`, `[3, 3, 3, 3]` and `[3, 3, 6]`

#### Scenario: Heights

- **WHEN** the default height is computed for a row of KPI cards, a row with a KPI card and a bar chart, and a row with a chart and a table
- **THEN** it is 2, 4 and 5

### Requirement: Lines at a narrow width

`rowLines(row, widthPx)` (pure, exported) SHALL say how a row is drawn at a canvas width, with a 16 px gutter. A line SHALL use the proportions of its widgets' `w` while each widget has its `minWidthPx`; else equal widths while each then has it. The row is one line if either works; else `k` lines, the smallest `k` from 2 to `n` where every line works, split evenly in order, earlier lines taking the extra one. With `k = n` each widget fills its line, even below its minimum.

#### Scenario: Four KPI cards with the chat open

- **WHEN** a row of four KPI cards is drawn on a canvas of 892 px (a 1280 px window with the chat open: 1280 - 340 - 48 px of page padding)
- **THEN** it is one line of four cards of 211 px each

#### Scenario: Four KPI cards on a narrow canvas

- **WHEN** the same row is drawn at 760 px
- **THEN** it is two lines of two cards (a card would be 178 px in one line), each line filling the width

#### Scenario: Two charts at 600 px

- **WHEN** a row of a KPI card and two charts (`w` `[3, 5, 4]`, `h` 4) is drawn at 600 px
- **THEN** it is two lines: the KPI card and the first chart 4 rows high, then the second chart alone, filling the width, 4 rows high

#### Scenario: A KPI card left alone

- **WHEN** a row of two KPI cards and a chart is drawn in three lines
- **THEN** the lines of the KPI cards are 160 px high and the chart's line keeps the row's height

#### Scenario: Below 600 px

- **WHEN** the canvas is 500 px wide
- **THEN** every widget is a line of its own, in the reading order

#### Scenario: Equal widths before a break

- **WHEN** a row of two charts (`w` `[8, 4]`) is drawn at 652 px
- **THEN** it is one line of two charts of 318 px each, not two lines, and the row's `w` is still `[8, 4]`

### Requirement: A layout from the model

For a dashboard the AI builds (the first dashboard of `POST /api/v1/generate`, and a chat turn with outcome `changes` on a dashboard that had no widget other than `Filter`), `modelLayout(widgets)` (pure, exported) SHALL take from the model's layout only the order and the neighbours and compute the sizes: the rows are read as in "Rows of a layout" steps 1 to 3; then the KPI cards of a row that also holds other types SHALL move into a row of their own just before it (more than four then split as in step 3); then a `LineChart` with `longLine.lines` (3) or more measures, or with more than `longLine.points` (90) points where that is known from the query, SHALL be alone in its row, the widgets before and after it in that row forming rows of their own; every row then gets the default sizes, and the result is written with `toLayout`. The number of points is known only when the chart's time dimension has a `bucket` and the query has a `between` filter on the same field (and table) with two date values: it is the number of buckets in that range, both ends included. Otherwise it is unknown and the chart is not moved. The model's `w` and `h` SHALL NOT be used.

#### Scenario: A KPI card beside a chart

- **WHEN** the model puts a KPI card and a bar chart in row 0 and a table in row 4
- **THEN** the stored layout has the KPI card alone in the first row (`w` 12, `h` 2), the bar chart alone in the second (`w` 12, `h` 4) and the table in the third (`w` 12, `h` 5)

#### Scenario: A busy line chart

- **WHEN** the model puts a line chart with three measures beside a bar chart in one row
- **THEN** the line chart is alone in its row and the bar chart in the next

#### Scenario: Many points

- **WHEN** a line chart has a day bucket and a `between` filter from 2026-01-01 to 2026-06-30 on the same field, beside a bar chart
- **THEN** the line chart is alone in its row (181 points); with a month bucket it stays beside the bar chart

#### Scenario: Gaps and odd sizes from the model

- **WHEN** the model's widgets leave rows 2 and 3 empty and give a KPI card `w` 5 and a chart `h` 7
- **THEN** the stored layout has no empty row and only default sizes

### Requirement: A widget added or changed later

For a chat turn with outcome `changes` on a dashboard that already has widgets, and for a model edit of one widget, `mergeLayout(stored, answer)` (pure, exported) SHALL compute the stored layout of the new version:

- Widgets the answer does not hold SHALL keep their rows, widths and heights.
- A new widget whose answer `row` is past the last stored row (the model was told to put a new widget below the others unless the request names a place) SHALL be placed by the rule of item 9: a new `KpiCard` at the end of the first row of KPI cards only that has fewer than four; a new `LineChart` or `BarChart` beside a `LineChart` or `BarChart` that is alone in the last row; any other new widget, and a KPI card or chart with no such row, in a new row at the end.
- A new widget whose answer `row` equals the stored `row` of a row (the request named a place, "next to Revenue") SHALL join that row at its place in the order of `col`, when the row has fewer than four widgets; otherwise it SHALL get a new row just above that row; for an answer `row` between the stored rows it SHALL get a new row at that place in the order.
- A row that gets a widget takes the default widths and at least the default height; a new row has the default sizes, except a size asked for below. The model's `w` and `h` of a new widget are used only as a size asked for.
- A widget the answer replaces SHALL keep its place when the answer keeps its `row` and its place in the order of `col`. When the answer's `(row, col)` puts it elsewhere (a person asked "move it to the top"), it SHALL be moved as a new widget with a named place is placed (above), the row it left taking the default widths and at least its default height.
- A size asked for: when the answer gives a widget another `w` than the stored one (or, for a new widget, a `w` other than the default), that widget SHALL get that `w`, held from its `minW` to 12 minus the `minW` of the others in its row, and the other widgets of the row SHALL share the rest in proportion to their widths (floor, the remainder to the first ones, each held to its `minW`); a widget alone in its row keeps 12. When the answer gives another `h`, its row SHALL get that height, held from the row's largest minimum to `maxH`. A row drawn in several lines still takes the width: the lines are a drawing only.
- A row whose widgets no longer meet the row bounds (a KPI card replaced by a chart) SHALL take the default widths and at least the default height.
- The `Filter` widgets and the result SHALL be written with `toLayout`.

A model answer is validated with `positions: "order"` (`dashboard-validation` "Model answers are checked without positions"): an overlap or a position outside the grid is not an issue in a model answer, because the positions give only the order and the rows, so the model can ask for a size in a full row ("make Revenue wider" in a row of four KPI cards) without a repair. Sizes outside the row bounds are still issues and are repaired.

#### Scenario: A KPI card added

- **GIVEN** a row of three KPI cards and a row of two charts
- **WHEN** a chat turn adds a KPI card
- **THEN** the first row has four KPI cards of `w` 3, and the chart row is unchanged

#### Scenario: A chart added beside a lonely chart

- **GIVEN** the last row holds one bar chart, `w` 12
- **WHEN** a chat turn adds a line chart
- **THEN** the last row has the bar chart and the line chart, `w` `[6, 6]`, `h` at least 4

#### Scenario: A table added

- **WHEN** a chat turn adds a table
- **THEN** it is alone in a new last row, `w` 12, `h` 5, and every other widget keeps its place and size

#### Scenario: A taller chart

- **GIVEN** a bar chart alone in the last row, `h` 4
- **WHEN** a chat change replaces it with the same chart and `h` 6
- **THEN** the stored row is 6 rows high

#### Scenario: Wider in a full row

- **GIVEN** a row of four KPI cards at `w` 3, the first "Revenue"
- **WHEN** a chat change answers "Revenue" with `w` 6 at its stored place (overlapping its neighbour)
- **THEN** the answer is not repaired, and the stored row is `[6, 2, 2, 2]`

#### Scenario: A place asked for

- **GIVEN** a row of one bar chart "Revenue" at row 2 and a table row below
- **WHEN** a chat turn adds a line chart with `row` 2 and `col` 6 ("a trend next to Revenue")
- **THEN** the row holds the bar chart and the line chart at `[6, 6]`, and the table row is unchanged

#### Scenario: Moved to the top

- **GIVEN** four KPI cards in the first row (stored `row` 0) and a table alone in the last row
- **WHEN** a chat change answers the table with `row` 0 and `col` 0 ("move the table to the top")
- **THEN** the table is in a new first row above the KPI cards, `w` 12, `h` 5, and the other rows follow in their order

#### Scenario: Other widgets stay

- **GIVEN** a person moved a table to the top row by hand
- **WHEN** a chat turn changes the title of a chart
- **THEN** the table is still in the top row and every row keeps its widths and heights

### Requirement: Moves and resizes

`moveWidget(rows, id, target)` and `resizeWidget(rows, id, change)` (pure, exported) SHALL be the one rule for a move or a resize, whether by hand, by keyboard or from `mergeLayout`.

A move's `target` is a place inside a row (before a widget, or at the end) or between rows (a new row). A move SHALL NOT go into another row that already has four widgets. A move within the widget's own row SHALL keep every width and the height, only the order changes. A move to another row SHALL give both rows the default widths and at least their default height (each keeps its height when that is larger; the row the widget left takes the default of the types left in it, a row left empty goes). A move between rows SHALL make a new row of that widget alone, with `w` 12 and the default height of its type.

A resize SHALL change the width of a widget by whole columns (1/12) against its right neighbour, which takes the difference, each held to its `minW`; and the height of its row by whole rows, held from the largest minimum of the row's widgets (`minH`, 4 for a LineChart with several measures) to `maxH` (8). The last widget of a row has no right neighbour, so its resize changes the height only. A row taller than 8 (an old table) can be made lower, never higher. "Default" SHALL set the widths of a row to the default widths, or its height to the default height.

#### Scenario: Within a row

- **GIVEN** a row of a KPI card (`w` 3) and a chart (`w` 9)
- **WHEN** the KPI card is moved after the chart
- **THEN** the row is the chart (`w` 9) then the KPI card (`w` 3), with the same height

#### Scenario: To another row

- **GIVEN** a row of three charts (`w` 4 each, `h` 6) and a row of one table (`h` 5)
- **WHEN** a chart is moved beside the table
- **THEN** the first row has two charts, `w` `[6, 6]`, `h` 6, and the second the table and the chart, `w` `[6, 6]`, `h` 5

#### Scenario: A full row

- **WHEN** a widget is moved into another row that has four widgets
- **THEN** the move is refused and nothing changes

#### Scenario: A new row

- **WHEN** a KPI card is moved between two rows
- **THEN** it is alone in a new row, `w` 12, `h` 2

#### Scenario: Width against the neighbour

- **GIVEN** a row of two charts, `w` `[6, 6]`
- **WHEN** the first is made 2 columns wider, and then 8 wider
- **THEN** the row is `[8, 4]`, and then `[9, 3]` (the neighbour stops at 3)

#### Scenario: The last widget

- **WHEN** the last widget of a row is resized
- **THEN** only the row's height changes

#### Scenario: Height bounds

- **WHEN** a row of KPI cards is made lower than 2 rows, and a row with a chart higher than 8
- **THEN** they stop at 2 and at 8

### Requirement: A new KPI card shares its row

This is an exception to "A size asked for" of "A widget added or changed later". When a new `KpiCard` joins a row that holds only KPI cards, `mergeLayout` SHALL ignore the card's answered `w`: the row SHALL take the default widths, so its cards share it equally. A new card's `h` and the sizes of replaced widgets are unchanged.

#### Scenario: A second KPI card asked 12 wide

- **GIVEN** a row of one KPI card, `w` 12
- **WHEN** a chat turn adds a KPI card with `w` 12
- **THEN** the row holds both at `w` `[6, 6]` and is drawn as one line

#### Scenario: A third card

- **GIVEN** a row of two KPI cards at `w` `[6, 6]`
- **WHEN** a chat turn adds a KPI card with `w` 6
- **THEN** the row is `[4, 4, 4]`

#### Scenario: Not a KPI row

- **GIVEN** a row with a bar chart
- **WHEN** a chat turn adds a KPI card beside it with `w` 4
- **THEN** the card's `w` is 4, as a size asked for

### Requirement: Heights of drawn lines

Each line of `rowLines` SHALL keep the row's height, except a line of KPI cards only in a row drawn in several lines, which is `defaultH.KpiCard` (160 px). Below `rowsFromPx` (600 px) every widget SHALL be a line of its own, in the same order, with the same height rule. The lines are a drawing only: the stored layout SHALL NOT change.

#### Scenario: Stored layout

- **WHEN** a row is drawn with equal widths or in several lines
- **THEN** no layout is saved
