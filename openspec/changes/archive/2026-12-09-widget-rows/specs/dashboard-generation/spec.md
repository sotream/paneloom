## MODIFIED Requirements

### Requirement: Per-widget outcomes

When the answer to the repair call parses but still has validation issues, the flow SHALL judge the widgets one by one (the issues are those of `validateDashboard` for that answer with `positions: "order"`, `dashboard-validation` "Model answers are checked without positions", as for every check of a model answer). If any issue has no `widgetIndex` (it concerns the dashboard itself: `version`, `title`, the widget count, unknown keys at the top level), the result SHALL be `status` `"failed"` with `error.code` `"invalid_dashboard"` and `error.issues` the issues. Otherwise a widget is an error if any issue has its `widgetIndex`. The widgets that are not errors SHALL be validated again as a dashboard of their own (so that a widget whose partner was dropped, for example a `Filter` that targets a dropped widget, is judged with the partner gone); a widget that gets issues in that round becomes an error too, with those issues (their `widgetIndex` and the index in their `path` mapped back to the original position), and the step repeats until no new error appears. If no widget remains, the result SHALL be `status` `"failed"`, `error.code` `"no_valid_widgets"`, `error.issues` all issues. Otherwise the result is `"partial"` with the surviving widgets. `dashboard.title` and `dashboard.version` are the model's.

#### Scenario: One bad widget

- **GIVEN** a scripted provider with `[json(BAD_COLUMN(EXAMPLE_DASHBOARD)), json(BAD_COLUMN(EXAMPLE_DASHBOARD))]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"partial"`; `dashboard.widgets` has the ids `leads-total`, `leads-by-stage`, `recent-leads`; `widgets` is `[ok 0, error 1 with issues containing { code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", widgetIndex: 1 }, ok 2, ok 3]`; and `validateDashboard(result.dashboard, { schema })` is `ok`

#### Scenario: Overlap blames the later widget

- **GIVEN** the answer `EXAMPLE_DASHBOARD` with `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }`, twice
- **WHEN** `generateDashboard` is called
- **THEN** there is no `layout_overlap` issue, no repair is asked for it, the result is `status` `"ok"`, and the layout the server stores (`modelLayout`, `generation-api`) has no overlap
- **WHEN** widget 2 has `h` `9` instead, twice
- **THEN** widget 2 has `status` `"error"` with a `layout_too_large` issue and the other three are `"ok"`

#### Scenario: A filter loses its target

- **GIVEN** the answer `EXAMPLE_DASHBOARD` plus a `Filter` widget `stage-filter` at row 0, column 0, 3 wide, 1 high, with `props.targets` `["leads-per-month"]`, `leads-total` moved to `{ "col": 0, "row": 1, "w": 3, "h": 2 }`, and widget 1 (`leads-per-month`) broken as in `BAD_COLUMN`, given twice
- **WHEN** `generateDashboard` is called
- **THEN** the outcomes of widget 1 and of `stage-filter` (index 4) are `"error"`, the `stage-filter` issues include `invalid_target` with `received` `"leads-per-month"` and `widgetIndex` `4`, and the dashboard holds the three other widgets

#### Scenario: Dashboard-level problems

- **GIVEN** the answer `EXAMPLE_DASHBOARD` with `version` `2`, twice
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"invalid_dashboard"`, `error.issues` contains `{ code: "unsupported_version", path: "/version" }` and there is no `dashboard`

#### Scenario: Nothing survives

- **GIVEN** an answer in which every widget has an unknown column, twice
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"no_valid_widgets"`

#### Scenario: Widget outcome fields

- **GIVEN** an answer in which widget 0 has `id` `"Bad Id"` and widget 1 has `component` `"Gauge"`, twice
- **WHEN** `generateDashboard` is called
- **THEN** the outcomes are `{ index: 0, id: "Bad Id", component: "KpiCard", status: "error", issues: [...] }` and `{ index: 1, id: "leads-per-month", status: "error", issues: [...] }` (no `component` for an unknown one)
