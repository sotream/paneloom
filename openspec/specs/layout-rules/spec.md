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

A widget's `w` and `h` SHALL be at least `catalog[component].size.min` and at most `size.max`. A violation of the minimum SHALL be reported as `layout_too_small` at `<widget>/layout` with `expected` `{ "minW": <n>, "minH": <n> }` and `received` `{ "w": <n>, "h": <n> }`; of the maximum as `layout_too_large` with `expected` `{ "maxW": <n>, "maxH": <n> }` and the same `received`. A widget can have both issues.

#### Scenario: Too narrow

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/w` set to `1`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` has exactly one issue: `{ code: "layout_too_small", path: "/widgets/0/layout", expected: { minW: 2, minH: 2 }, received: { w: 1, h: 2 } }`

#### Scenario: Too large

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/h` set to `4`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "layout_too_large", path: "/widgets/0/layout", expected: { maxW: 4, maxH: 3 }, received: { w: 3, h: 4 } }`

#### Scenario: Both minimum and maximum

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout` set to `{ "col": 0, "row": 0, "w": 1, "h": 5 }`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains both a `layout_too_small` and a `layout_too_large` issue at `/widgets/0/layout`

#### Scenario: Sizes at the limits

- **WHEN** a `Filter` widget has `w` `2`, `h` `1`, and another has `w` `6`, `h` `2`, each on a free area of the grid
- **THEN** neither produces a size issue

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
