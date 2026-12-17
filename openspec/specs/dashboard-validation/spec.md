# dashboard-validation Specification

## Purpose
TBD - created by archiving change add-catalog-and-validator. Update Purpose after archive.

## Requirements

### Requirement: Validator API and result shapes

`validateDashboard(input: unknown, options?: { schema?: SourceSchema }): ValidationResult` and `validateWidget(input: unknown, options?: { schema?: SourceSchema, others?: readonly Widget[] }): WidgetValidationResult` SHALL be exported by `@paneloom/catalog`. A result SHALL be `{ ok: true, value }` or `{ ok: false, errors: ValidationIssue[], truncated: boolean }`. On success `value` SHALL be a deep copy of the input (equal in content, not the same object) typed as `Dashboard` or `Widget`; the input SHALL NOT be modified (it may be deeply frozen). The functions SHALL NOT throw for any `input` (including `undefined`, `null`, numbers, strings, arrays, objects with the key `__proto__`, very deep or very large values, and values that are not JSON). Without `options.schema` no schema-aware check runs. `issueCodes` SHALL be exported and list every code in the table of this spec.

A `ValidationIssue` SHALL be `{ code, path, message, widgetIndex?, widgetId?, expected?, received?, allowed? }`:

- `code`: one of `issueCodes`.
- `path`: an RFC 6901 JSON Pointer to the offending value (the root is the empty string; `~` is written `~0` and `/` is written `~1` in keys). For `validateWidget` the root is the widget itself (`/props/title`).
- `message`: a non-empty single-line English sentence, at most 300 characters, free of stack traces.
- `widgetIndex`: the index in `widgets`, present for issues inside a widget of `validateDashboard`. `widgetId`: the widget's `id`, present when that widget has an `id` that is a string of at most 40 characters.
- `expected`, `received`, `allowed`: only where the table says. `allowed` has at most 50 strings. A string in `received` is cut at 100 characters.

| code | meaning | path points to | `expected` / `received` / `allowed` |
| --- | --- | --- | --- |
| `invalid_type` | wrong JSON type | the value | `expected` type name (`object`, `array`, `string`, `number`, `integer`, `boolean`); `received` type name (`null`, `array`, `object`, `string`, `number`, `boolean`, `undefined`) |
| `required` | a required key is missing | the missing key | none |
| `unknown_key` | a key that is not allowed | the unknown key | none |
| `invalid_value` | value outside an enum, pattern or text-safety rule | the value | enums: `allowed` and `received`; others: `received` (omitted for text-safety violations) |
| `too_small` | below a minimum | the value | `expected` the minimum; `received` the length (strings, arrays) or the value (numbers) |
| `too_big` | above a maximum | the value | `expected` the maximum; `received` as for `too_small` |
| `unknown_component` | `component` is a string that is not in `componentNames` | `<widget>/component` | `allowed` the names; `received` the string |
| `unsupported_version` | `version` is an integer other than `1` | `/version` | `expected` `1`; `received` the integer |
| `duplicate_id` | a widget `id` already used by an earlier widget | `<widget>/id` | `received` the id |
| `duplicate_alias` | an alias already used in the same query by an earlier measure or dimension (measures first, then dimensions) | `<query>/measures/<k>/alias` or `.../dimensions/<k>/alias` | `received` the alias |
| `duplicate_value` | a repeated item in `props.columns` or `props.targets` | the repeated item (the later one) | `received` the item |
| `unknown_alias` | `orderBy[k].by` or `props.columns[k]` names no alias of the query | `.../by` or `.../columns/<k>` | `allowed` the aliases, measures first then dimensions; `received` |
| `unknown_source` | `query.source` not in `schema.sources` | `<query>/source` | `allowed` the source ids; `received` |
| `unknown_table` | `query.table` not in that source | `<query>/table` | `allowed` the table names; `received` |
| `unknown_column` | a `field` not a column of the table | the `field` value | `allowed` the column names; `received` |
| `type_mismatch` | a column type that does not fit the use | see the schema-aware requirement | see there |
| `data_requirement` | the query does not meet the component's data requirements | see the data requirement | `expected` and `received` as stated there |
| `invalid_target` | a `Filter` target that is unknown, is the Filter itself, or is another Filter | `<widget>/props/targets/<k>` | `allowed` ids of the other non-Filter widgets; `received` the id |
| `layout_out_of_bounds`, `layout_too_small`, `layout_too_large`, `layout_overlap`, `pairing` | layout rules | see `layout-rules` | see there |

#### Scenario: Success

- **WHEN** `validateDashboard(EXAMPLE_DASHBOARD)` is called
- **THEN** the result is `{ ok: true, value }`, `value` deep-equals `EXAMPLE_DASHBOARD`, and `value !== EXAMPLE_DASHBOARD`

#### Scenario: Copy is independent

- **GIVEN** the result of the previous scenario
- **WHEN** `value.widgets[0].props.title` is changed
- **THEN** `EXAMPLE_DASHBOARD.widgets[0].props.title` is still `"Leads"`

#### Scenario: Frozen input

- **WHEN** `validateDashboard` is called with `EXAMPLE_DASHBOARD` deeply frozen
- **THEN** it returns `ok` and does not throw

#### Scenario: Never throws

- **WHEN** `validateDashboard` and `validateWidget` are called with each of `undefined`, `null`, `0`, `""`, `[]`, `[[]]`, `{}`, `{ "widgets": 5 }`, `Symbol("x")`, `() => 1`, a `BigInt`, an object with a getter that throws, a 100000-level nested array, and a cyclic object
- **THEN** each call returns `{ ok: false, errors, truncated }` with at least one issue and none throws

#### Scenario: Not an object

- **WHEN** `validateDashboard(null)` is called
- **THEN** `errors` equals `[{ code: "invalid_type", path: "", message: <string>, expected: "object", received: "null" }]`

#### Scenario: Prototype key

- **GIVEN** `input = JSON.parse('{"version":1,"title":"t","widgets":[],"__proto__":{"polluted":true}}')`
- **WHEN** `validateDashboard(input)` is called
- **THEN** the result has an issue `{ code: "unknown_key", path: "/__proto__" }` and `({}).polluted` is `undefined`

#### Scenario: Pointer escaping

- **GIVEN** `EXAMPLE_DASHBOARD` with the key `"a/b~c"` added to `/widgets/0/props`
- **WHEN** `validateDashboard` is called
- **THEN** there is an issue `{ code: "unknown_key", path: "/widgets/0/props/a~1b~0c" }`

#### Scenario: Issue fields

- **GIVEN** any invalid dashboard
- **WHEN** `validateDashboard` is called
- **THEN** every issue has a `code` in `issueCodes`, a string `path` that is `""` or starts with `/`, a non-empty single-line `message` of at most 300 characters, and no key other than the eight listed

### Requirement: Structural issues

Structural problems SHALL be reported with these codes and paths. When a widget has a structural issue, no semantic issue (data requirement, alias, schema-aware, layout bounds, size, overlap, pairing, target) SHALL be reported for that widget, and the widget SHALL NOT take part in dashboard-wide checks; other widgets are checked normally.

#### Scenario: Empty object

- **WHEN** `validateDashboard({})` is called
- **THEN** `errors` has exactly three issues, in this order: `{ code: "required", path: "/title" }`, `{ code: "required", path: "/version" }`, `{ code: "required", path: "/widgets" }`

#### Scenario: Version problems

- **WHEN** `version` is `2`, `0`, `-1`, `"1"`, `1.5`
- **THEN** the issues are, in order: `{ code: "unsupported_version", path: "/version", expected: 1, received: 2 }`, the same with `received: 0`, with `received: -1`, `{ code: "invalid_type", path: "/version", expected: "integer", received: "string" }`, `{ code: "invalid_type", path: "/version", expected: "integer", received: "number" }`

#### Scenario: A wrong version stops widget checks

- **GIVEN** `EXAMPLE_DASHBOARD` with `version` `2` and an unknown key added to `/widgets/0`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly the single `unsupported_version` issue

#### Scenario: Too many widgets

- **GIVEN** a dashboard with 25 widgets, each of them invalid
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "too_big", path: "/widgets", expected: 24, received: 25, ... }]`

#### Scenario: Unknown component

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/component` set to `"Gauge"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly one issue: `{ code: "unknown_component", path: "/widgets/0/component", allowed: ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"], received: "Gauge", widgetIndex: 0, widgetId: "leads-total" }` (the props of that widget are not checked)

#### Scenario: Component of the wrong type or missing

- **WHEN** `/widgets/0/component` is `7`, and when it is removed
- **THEN** the issues are `{ code: "invalid_type", path: "/widgets/0/component", expected: "string", received: "number" }` and `{ code: "required", path: "/widgets/0/component" }`

#### Scenario: Enum value

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/props/format` set to `"euro"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "invalid_value", path: "/widgets/0/props/format", allowed: ["number", "percent", "currency"], received: "euro", widgetIndex: 0, widgetId: "leads-total" }]`

#### Scenario: Missing required prop and unknown prop

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/props/title` removed and `"colour": "red"` added to `/widgets/0/props`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "required", path: "/widgets/0/props/title" }` and `{ code: "unknown_key", path: "/widgets/0/props/colour" }` and nothing else

#### Scenario: Numeric ranges

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/col` set to `12` and `/widgets/1/confidence` set to `1.5`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "too_big", path: "/widgets/0/layout/col", expected: 11, received: 12 }` and `{ code: "too_big", path: "/widgets/1/confidence", expected: 1, received: 1.5 }`

#### Scenario: Wrong id

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/id` set to `"Bad Id"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly one issue `{ code: "invalid_value", path: "/widgets/0/id", received: "Bad Id", widgetIndex: 0, widgetId: "Bad Id", message: <string> }` (`widgetId` is present because the id is a string of at most 40 characters)

#### Scenario: Measure without field

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/query/measures/0` set to `{ "agg": "sum", "alias": "lead_count" }`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "required", path: "/widgets/0/query/measures/0/field", ... }]`

#### Scenario: Filter condition errors

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/query/filters` set to `[{ "field": "amount", "op": "like", "value": "a" }]`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly one issue `{ code: "invalid_value", path: "/widgets/2/query/filters/0/op", allowed: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"], received: "like", ... }`

#### Scenario: Between needs two values

- **GIVEN** a filter `{ "field": "amount", "op": "between", "value": [1, 2, 3] }` in `/widgets/2/query/filters`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "too_big", path: "/widgets/2/query/filters/0/value", expected: 2, received: 3 }`

#### Scenario: Control character in text

- **GIVEN** `EXAMPLE_DASHBOARD` with `/title` set to `"A\nB"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly one issue `{ code: "invalid_value", path: "/title" }` without `received`

#### Scenario: Structural error isolates the widget

- **GIVEN** `EXAMPLE_DASHBOARD` with an unknown key added to `/widgets/0` and `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }` (which overlaps `leads-per-month`)
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains the `unknown_key` issue for widget 0 and the `layout_overlap` issue for widget 2

### Requirement: Dashboard-wide and widget-level semantic rules

After structure, the validator SHALL apply these rules to each structurally valid widget.

Duplicate ids: a widget whose `id` equals that of an earlier widget gets `duplicate_id` at `<widget>/id`.

Data requirements (from `catalog[component].data`): the number of measures outside `[measures.min, measures.max]` gives `data_requirement` at `<widget>/query/measures` with `expected` `{ "min": n, "max": n }` and `received` the count; the same for `dimensions` at `<widget>/query/dimensions`; measures plus dimensions above `maxTotal` gives `data_requirement` at `<widget>/query` with `expected` `{ "max": n }` and `received` the total; with `kind` `time`, a dimension without `bucket` gives `data_requirement` at `<widget>/query/dimensions/<k>` with `expected` `"bucket"`; with `kind` `plain`, a dimension with a `bucket` gives `data_requirement` at `<widget>/query/dimensions/<k>/bucket` with `expected` `"no bucket"`. A query with no measure and no dimension is a `data_requirement` at `<widget>/query` with `expected` `{ "min": 1 }` and `received` `0`.

Aliases: `duplicate_alias` and `unknown_alias` as in the table. `props.columns` and `props.targets` repeats give `duplicate_value`.

Filter targets: for a `Filter`, each item of `props.targets` that is the Filter's own `id`, the `id` of another `Filter`, or (when the other widgets are known) not the `id` of any other widget, gives `invalid_target`. In `validateDashboard` the other widgets are those of the dashboard. In `validateWidget` they are `options.others`; when `options.others` is absent, only the self-target check runs.

Layout: the rules of `layout-rules`. In `validateWidget`, overlap, duplicate id and pairing are checked against `options.others` (paths relative to the widget, for example `/layout`, `/id`, `/layout/row`); when it is absent they are skipped.

#### Scenario: Duplicate id

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/id` set to `"leads-total"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "duplicate_id", path: "/widgets/1/id", received: "leads-total", widgetIndex: 1, widgetId: "leads-total", message: <string> }]`

#### Scenario: Too few dimensions for a line chart

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/query/dimensions` set to `[]` and `/widgets/1/query/orderBy` set to `[]`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "data_requirement", path: "/widgets/1/query/dimensions", expected: { min: 1, max: 1 }, received: 0, ... }]`

#### Scenario: Line chart needs a time bucket

- **GIVEN** `EXAMPLE_DASHBOARD` with `bucket` removed from `/widgets/1/query/dimensions/0`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "data_requirement", path: "/widgets/1/query/dimensions/0", expected: "bucket", ... }]`

#### Scenario: Too many measures for a KPI

- **GIVEN** `EXAMPLE_DASHBOARD` with a second measure `{ "agg": "sum", "field": "amount", "alias": "total" }` added to `/widgets/0/query/measures`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "data_requirement", path: "/widgets/0/query/measures", expected: { min: 1, max: 1 }, received: 2, ... }]`

#### Scenario: Too many columns

- **GIVEN** a `DataTable` with 7 measures and 6 dimensions (13 together)
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "data_requirement", path: "/widgets/<i>/query", expected: { max: 12 }, received: 13 }`

#### Scenario: Empty query

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/3/query/dimensions` set to `[]` and `/widgets/3/query/orderBy` set to `[]`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "data_requirement", path: "/widgets/3/query", expected: { min: 1 }, received: 0, ... }]`

#### Scenario: Duplicate alias

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/3/query/dimensions/1/alias` set to `"name"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "duplicate_alias", path: "/widgets/3/query/dimensions/1/alias", received: "name", ... }]`

#### Scenario: orderBy names no alias

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/query/orderBy/0/by` set to `"nope"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `[{ code: "unknown_alias", path: "/widgets/1/query/orderBy/0/by", allowed: ["lead_count", "month"], received: "nope", ... }]`

#### Scenario: Table columns

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/3/props/columns` set to `["name", "nope", "name"]`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` is exactly `{ code: "unknown_alias", path: "/widgets/3/props/columns/1", allowed: ["name", "stage", "created"], received: "nope" }` and `{ code: "duplicate_value", path: "/widgets/3/props/columns/2", received: "name" }`, in that order

#### Scenario: Filter targets

- **GIVEN** `EXAMPLE_DASHBOARD` plus `stage-filter` (as defined in `layout-rules`, at `{ "col": 0, "row": 0, "w": 3, "h": 1 }` with `leads-total` moved to row 1) whose `props.targets` is `["stage-filter", "nope", "leads-by-stage"]`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` has exactly two issues: `{ code: "invalid_target", path: "/widgets/4/props/targets/0", allowed: ["leads-total", "leads-per-month", "leads-by-stage", "recent-leads"], received: "stage-filter" }` and the same with path `.../1` and `received: "nope"`

#### Scenario: Targeting another filter

- **GIVEN** two `Filter` widgets `f1` and `f2` where `f1` has `props.targets` `["f2"]`
- **WHEN** `validateDashboard` is called
- **THEN** there is an `invalid_target` issue at `/widgets/<index of f1>/props/targets/0`

#### Scenario: Filter query shape

- **GIVEN** a `Filter` whose dimension has `"bucket": "day"`
- **WHEN** `validateDashboard` is called
- **THEN** `errors` contains `{ code: "data_requirement", path: "/widgets/<i>/query/dimensions/0/bucket", expected: "no bucket" }`

### Requirement: Schema-aware checks

With `options.schema`, for each structurally valid widget the validator SHALL check the query against the schema, in this order, stopping at the first level that fails for that widget (a failed level suppresses the deeper ones for the widget): source (`unknown_source`), table (`unknown_table`), then every `field` of measures, dimensions, filters and, for `Filter` widgets, nothing else (`unknown_column`, checked in the order measures, dimensions, filters). Names are compared exactly and case-sensitively. Then, for fields that exist, `type_mismatch` SHALL be reported as follows (logical column types `number`, `text`, `boolean`, `date`, `timestamp`, `other`):

- `sum`, `avg` need `number`; `min`, `max` need `number`, `date` or `timestamp`; `count`, `count_distinct` fit any. Path: `<query>/measures/<k>/field`; `allowed` the fitting types; `received` the column type.
- A dimension with a `bucket` needs `date` or `timestamp`. Path: `<query>/dimensions/<k>/field`; `allowed` `["date", "timestamp"]`; `received` the column type.
- A `Filter` widget with `props.control` `date_range` needs its dimension to be `date` or `timestamp`. Same path and `allowed`.
- A condition's `op` must fit the column type: `number`: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `not_in`, `between`; `text`: `eq`, `neq`, `in`, `not_in`, `contains`, `starts_with`; `boolean`: `eq`, `neq`, `in`, `not_in`; `date` and `timestamp`: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `not_in`, `between`; `other`: none. `is_null` and `is_not_null` fit every type. A misfit gives `type_mismatch` at `<query>/filters/<k>/op` with `allowed` the column types that support that `op` (in the order `number`, `text`, `boolean`, `date`, `timestamp`) and `received` the column type; the value of that condition is then not checked.
- Each condition value (each element for `in`, `not_in`, `between`) must fit the column type: `number` a number, `text` a string, `boolean` a boolean, `date` or `timestamp` a string that is an ISO 8601 date or date-time (`YYYY-MM-DD`, optionally `THH:MM`, `:SS`, `.fraction`, and `Z` or `+HH:MM`/`-HH:MM`) denoting a real calendar date. A misfit gives `type_mismatch` at `<query>/filters/<k>/value` (or `/value/<i>`) with `expected` the column type and `received` the JSON type name of the value. Its message SHALL be "The value does not fit a <type> column."; for a `date` column it SHALL add " Write it as ISO 8601: 2025-02-01." and for a `timestamp` column " Write it as ISO 8601: 2025-02-01 or 2025-02-01T00:00:00Z.", so that the repair call knows the format (the message is repair feedback; no prompt id changes).

#### Scenario: Unknown source

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/query/source` set to `"erp"`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "unknown_source", path: "/widgets/0/query/source", allowed: ["crm"], received: "erp", ... }]`

#### Scenario: Unknown table

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/query/table` set to `"leadz"`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "unknown_table", path: "/widgets/0/query/table", allowed: ["leads"], received: "leadz", ... }]`

#### Scenario: Unknown column

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/query/dimensions/0/field` set to `"createdat"`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", allowed: ["id", "name", "stage", "amount", "created_at", "closed"], received: "createdat", ... }]`

#### Scenario: Column names are not interpreted

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/query/dimensions/0/field` set to `"created_at; DROP TABLE leads"`
- **WHEN** `validateDashboard` is called without a schema, and again with `{ schema: EXAMPLE_SCHEMA }`
- **THEN** the first call is `ok`; the second has exactly one `unknown_column` issue

#### Scenario: Without a schema the checks are skipped

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/query/table` set to `"leadz"`
- **WHEN** `validateDashboard(...)` is called without `options.schema`
- **THEN** the result is `ok`

#### Scenario: Sum of text

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/query/measures/0` set to `{ "agg": "sum", "field": "stage", "alias": "lead_count" }`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "type_mismatch", path: "/widgets/0/query/measures/0/field", allowed: ["number"], received: "text", ... }]`

#### Scenario: Bucket on text

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/query/dimensions/0/field` set to `"stage"`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "type_mismatch", path: "/widgets/1/query/dimensions/0/field", allowed: ["date", "timestamp"], received: "text", ... }]`

#### Scenario: Operator does not fit

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/query/filters` set to `[{ "field": "stage", "op": "gte", "value": "a" }]`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "type_mismatch", path: "/widgets/2/query/filters/0/op", allowed: ["number", "date", "timestamp"], received: "text", ... }]`

#### Scenario: Value does not fit

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/query/filters` set to `[{ "field": "amount", "op": "eq", "value": "abc" }]`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "type_mismatch", path: "/widgets/2/query/filters/0/value", expected: "number", received: "string", ... }]`

#### Scenario: Dates

- **GIVEN** `/widgets/2/query/filters` set to one condition `{ "field": "created_at", "op": "gte", "value": V }`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called for each `V` in `"2026-01-31"`, `"2026-01-31T10:30:00Z"`, `"2026-01-31T10:30:00.123+02:00"`, `"2026-02-30"`, `"yesterday"`, `"2026-1-1"`
- **THEN** the first three give `ok`; the last three each give one `type_mismatch` at `/widgets/2/query/filters/0/value` with `expected` `"timestamp"` and `received` `"string"`

#### Scenario: A date value names the format

- **GIVEN** `/widgets/2/query/filters` set to one condition `{ "field": "created_at", "op": "gte", "value": "yesterday" }`, and a schema where `leads` also has a `date` column `due_on`
- **WHEN** `validateDashboard(..., { schema })` is called, and again with the condition on `due_on` and the value `"next week"`, and with the condition `{ "field": "amount", "op": "gt", "value": "x" }`
- **THEN** the messages are "The value does not fit a timestamp column. Write it as ISO 8601: 2025-02-01 or 2025-02-01T00:00:00Z.", "The value does not fit a date column. Write it as ISO 8601: 2025-02-01." and "The value does not fit a number column."

#### Scenario: List and range values

- **GIVEN** `/widgets/2/query/filters` set to `[{ "field": "amount", "op": "between", "value": [1, "x"] }]`
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** `errors` is exactly `[{ code: "type_mismatch", path: "/widgets/2/query/filters/0/value/1", expected: "number", received: "string", ... }]`

#### Scenario: Date range control

- **WHEN** `validateWidget` is called with a `Filter` widget with `props` `{ "label": "Created", "control": "date_range" }` and dimension field `stage`, with `{ schema: EXAMPLE_SCHEMA }`
- **THEN** `errors` is exactly `[{ code: "type_mismatch", path: "/query/dimensions/0/field", allowed: ["date", "timestamp"], received: "text" }]` (plus `widgetId`)

#### Scenario: A failed level hides deeper ones

- **GIVEN** a widget with an unknown table and a field that does not exist
- **WHEN** `validateDashboard(..., { schema: EXAMPLE_SCHEMA })` is called
- **THEN** only `unknown_table` is reported for it

### Requirement: Ordering, truncation and determinism

`errors` SHALL be sorted by `widgetIndex` ascending (issues without `widgetIndex` first), then by `path` (plain string comparison), then by `code`. There SHALL be at most one issue per (`path`, `code`) pair and at most 50 issues; `truncated` SHALL be `true` if more than 50 would have been reported, `false` otherwise. The same input SHALL always give the same `errors`. Validation work SHALL be bounded: inputs with 100000 widgets, or a title of 10 million characters, SHALL be answered within 2 seconds.

#### Scenario: Order

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/query/orderBy/0/by` set to `"nope"` and `/widgets/0/props/format` set to `"euro"` and `/title` set to `""`
- **WHEN** `validateDashboard` is called
- **THEN** the issues come in this order: `/title` (no `widgetIndex`), `/widgets/0/props/format`, `/widgets/2/query/orderBy/0/by`

#### Scenario: Truncation

- **GIVEN** a dashboard with 24 widgets that each have three structural errors
- **WHEN** `validateDashboard` is called
- **THEN** `errors.length` is `50` and `truncated` is `true`

#### Scenario: Not truncated

- **WHEN** `validateDashboard` is called on a dashboard with exactly 50 issues
- **THEN** `errors.length` is `50` and `truncated` is `false`

#### Scenario: Determinism

- **WHEN** the same invalid input is validated twice
- **THEN** the two `errors` arrays are deeply equal

#### Scenario: Bounded work

- **WHEN** `validateDashboard` is called with `{ version: 1, title: "t", widgets: <100000 empty objects> }` and with a `title` of 10 million characters
- **THEN** both calls return within 2 seconds, the first with a single `too_big` issue at `/widgets`

### Requirement: Validating one widget

`validateWidget` SHALL apply the structural and semantic rules to a single widget, with paths relative to the widget (`/props/title`, `/layout`), no `widgetIndex`, and `widgetId` when applicable. It is meant for point edits: the caller passes the replacement widget and `options.others` (the other widgets of the dashboard, without the one being replaced).

#### Scenario: Valid replacement

- **GIVEN** `leads-by-stage` of `EXAMPLE_DASHBOARD` with `/props/title` changed to `"Stages"` and `others` the other three widgets
- **WHEN** `validateWidget(widget, { schema: EXAMPLE_SCHEMA, others })` is called
- **THEN** the result is `{ ok: true, value }` with `value` deep-equal to the widget

#### Scenario: Overlapping replacement

- **GIVEN** the same widget with `/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }`
- **WHEN** `validateWidget(widget, { others })` is called
- **THEN** `errors` is exactly `[{ code: "layout_overlap", path: "/layout", received: { overlapsWith: "leads-per-month" }, widgetId: "leads-by-stage", message: <string> }]`

#### Scenario: Id clash

- **GIVEN** the widget with `id` `"leads-total"` and `others` containing `leads-total`
- **WHEN** `validateWidget(widget, { others })` is called
- **THEN** `errors` contains `{ code: "duplicate_id", path: "/id", received: "leads-total" }`

#### Scenario: Others omitted

- **WHEN** `validateWidget` is called with a valid widget and no `options.others`
- **THEN** the result is `ok` (overlap, duplicate id and pairing are not checked)

#### Scenario: Structural error path

- **GIVEN** a widget with `/props/title` set to `""`
- **WHEN** `validateWidget(widget)` is called
- **THEN** `errors` is exactly `[{ code: "too_small", path: "/props/title", expected: 1, received: 0, widgetId: <the id>, message: <string> }]` (no `widgetIndex`)

### Requirement: A low-confidence widget carries a reason

`@paneloom/catalog` SHALL export `LOW_CONFIDENCE` (0.6). A widget is low confidence when its `confidence` is strictly below `LOW_CONFIDENCE`. `validateDashboard` and `validateWidget` SHALL accept an option `requireReason`, off by default. With it on, a widget that is low confidence and has no assumptions (absent or an empty array) SHALL be invalid with the issue code `missing_assumptions`, at the path of its `assumptions`, with a message that says what to add. A `Filter` widget SHALL be exempt. The option SHALL be on for the widgets the model produces in `generate`, `repair` and for the replacement widget of `edit` and `edit-repair`, and SHALL NOT be on for a stored document, for the check of the whole dashboard in `edit`, or for the HTTP validation of a saved document. The frontend SHALL use `LOW_CONFIDENCE` and SHALL NOT mark a `Filter` as low confidence.

#### Scenario: Low confidence without a reason

- **WHEN** a model-produced widget has `confidence` 0.4 and no `assumptions`
- **THEN** validation with `requireReason` fails with `missing_assumptions`, and the widget goes through the existing repair path

#### Scenario: The boundary

- **WHEN** `confidence` is 0.6 with no assumptions, or 0.59 with one assumption
- **THEN** validation with `requireReason` succeeds

#### Scenario: A Filter is exempt

- **WHEN** a `Filter` widget has `confidence` 0.3 and no assumptions
- **THEN** validation with `requireReason` succeeds, and the frontend shows no low-confidence badge for it

#### Scenario: Stored documents stay readable

- **WHEN** a stored dashboard has a widget with `confidence` 0.3 and no assumptions
- **THEN** it validates and loads as before, and an edit of another widget leaves it valid

#### Scenario: The default is unchanged

- **WHEN** `validateDashboard` or `validateWidget` is called without `requireReason`
- **THEN** the result is the same as before this change

### Requirement: Six join issue codes and per-table schema-aware checks

This requirement extends "Validator API and result shapes" and "Schema-aware checks". `issueCodes` SHALL gain `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias` and `join_disabled`, each with the meaning of the same-named `resolveJoins` issue of `query-joins`, `path` pointing to the offending `/joins/<k>` (or `/joins` for the count), `allowed` where `resolveJoins` gives it (the relation names of `join_ambiguous`; for `join_no_relation` and `join_fan_out` the names of the tables that are related by an allowed relation to an attached table, at most 50) and no `expected` or `received`. Each message SHALL be a plain sentence that tells the model what to do ("orders has many order_items: start from order_items and join orders", "There are two relations from orders to addresses: say which with via"), and SHALL NOT name a hidden column, a relation that is not in `schema`, or a table that is not in `schema`.

With `options.schema`, for a widget whose `query.source` and `query.table` are found, the validator SHALL, after the table check and before the column checks, call `resolveJoins(query, source.relations ?? [])`; a `join_*` issue stops the checks of that widget's query below the join level (as an unknown table does), a join `table` that is not a table of the source is `unknown_table` at `/joins/<k>/table` with `allowed` the table names. It SHALL then check each field reference against the columns of the table its `table` names (the base table when absent) with the existing rules: `unknown_column` (with that table's column names in `allowed`), `type_mismatch`, the `Filter` rules, the operator and value fits. A `table` on a reference that names no join and not the base is `unknown_table` at the reference. A Filter widget with `joins` or a reference `table` is `invalid_value` at the key, and so is a `table` on a measure with no `field`. When the source has no `relations` (absent or empty) any join is `join_no_relation`. A widget with no `joins` and no reference `table` SHALL be validated exactly as before, with the same issues in the same order. The `distinct` count of a column (the Filter rule) SHALL be that of the column of the table the reference names.

#### Scenario: A valid join

- **GIVEN** a schema with `orders`, `customers` and the relation `orders_customer_fk`, and the widget of the first scenario of `query-joins`
- **WHEN** it is validated with the schema
- **THEN** the result is ok

#### Scenario: One to many

- **GIVEN** the same schema with `order_items` to `orders`, and a widget on `orders` that joins `order_items`
- **WHEN** it is validated
- **THEN** the only error is `join_fan_out` at `/widgets/0/query/joins/0` and its message names `order_items` as the table to start from

#### Scenario: Ambiguous

- **GIVEN** two relations from `orders` to `addresses`
- **WHEN** a widget joins `addresses` with neither `via` nor `as`
- **THEN** the error is `join_ambiguous` with `allowed` the two names

#### Scenario: A joined column that does not exist

- **WHEN** a dimension is `{ field: "regoin", table: "customers" }`
- **THEN** the error is `unknown_column` at `/widgets/0/query/dimensions/0/field` with `allowed` the columns of `customers`

#### Scenario: A hidden joined column is unknown

- **GIVEN** `customers.tax_id` is not in the schema's columns (hidden)
- **WHEN** a measure uses it with `table: "customers"`
- **THEN** the error is `unknown_column` and `allowed` does not list it

#### Scenario: No relations in the schema

- **WHEN** a widget with a join is validated against a source with no `relations`
- **THEN** the error is `join_no_relation`

#### Scenario: Nothing changes without joins

- **WHEN** every widget of the existing tests is validated
- **THEN** the results are equal to before this change

### Requirement: Messages that point the repair the right way

The `message` of two issues SHALL say what to do, because the repair prompt passes it to the model:

- an `invalid_value` on a dimension's `bucket` whose value is `null` SHALL read "Leave bucket out for a dimension that is not grouped by time; a time bucket is one of: hour, day, week, month, quarter, year." (the list is the allowed buckets); any other invalid bucket keeps "Must be one of: ...". The issue's `code`, `path`, `allowed` and `received` are unchanged. (A billed Haiku run answered "Must be one of" by giving a text column a time bucket.)
- a `duplicate_value` on a DataTable column's `field` SHALL read "\"<alias>\" is listed twice; each column shows a different alias, so remove one of them." The code and path are unchanged. (A billed Haiku run answered an `unknown_alias` on a delta column by pointing it at an alias that another column already showed.)

The model layer already reads `"bucket": null` as absent (`model-prompt`), so the first message is for an answer that reaches the validator by another way (a saved or an imported dashboard).

#### Scenario: A null bucket

- **WHEN** a dashboard has `"bucket": null` on the dimension of its BarChart, and then `"bucket": "fortnight"`
- **THEN** the first issue is `invalid_value` with `received` `null` and the message above, and the second has the message "Must be one of: hour, day, week, month, quarter, year."

#### Scenario: A repeated column

- **WHEN** a DataTable lists the alias `name` twice
- **THEN** the issue is `duplicate_value` at the second column with the message above

### Requirement: An alias does not name another column of its table

`issueCodes` SHALL gain `alias_shadows_column`. With `schema` and `requireReason`, a dimension or a measure with a `field` SHALL fail with it, at its `alias`, `received` the alias, when the alias differs from its `field` and equals another column of the table the reference reads, both lowercased. The message SHALL name both columns and the fix; for a relation key (design 1) it SHALL name the right field and not offer a rename, else it is `alias-shadow-guard`'s. A count with no field, a column of another table, a hidden column, and the `id` of a join aliased `<join name>_id` SHALL NOT trigger it.

#### Scenario: The measured answer

- **GIVEN** the shop schema and a model widget on `orders` joined to `customers` with the dimension `{ "field": "id", "alias": "customer_id" }`
- **WHEN** it is validated with `schema` and `requireReason`
- **THEN** the only error is `alias_shadows_column` at `/widgets/0/query/dimensions/0/alias` with `received` `customer_id`, and the message names `orders.id` and `customer_id`

#### Scenario: The repair gets the message

- **GIVEN** a scripted provider that answers the widget above, then the same widget with `{ "table": "customers", "field": "id", "alias": "customer_id" }`
- **WHEN** `generate` runs
- **THEN** the first attempt is invalid with `alias_shadows_column`, the repair prompt holds its message, and the result is ok

#### Scenario: Honest and cross-table aliases pass

- **WHEN** a dimension is `orders.customer_id` as `customer_id`, or `customers.name` as `customer`, or `regions.market` as `region` while the base table has a `region` column, or a count with no field is aliased `id`
- **THEN** none gives `alias_shadows_column`

#### Scenario: A measure is checked too

- **WHEN** a measure is `{ "agg": "count", "field": "id", "alias": "customer_id" }` on `orders`
- **THEN** the error is `alias_shadows_column` at `/widgets/0/query/measures/0/alias`

#### Scenario: Case-insensitive

- **GIVEN** a table with the columns `ID` and `CustomerID`
- **WHEN** a dimension is `ID` as `customerid`, then `CustomerID` as `customerid`
- **THEN** the first gives `alias_shadows_column` and the second does not

#### Scenario: A hidden column is not named

- **GIVEN** `orders.card_id` is hidden (not in the schema)
- **WHEN** a dimension is `orders.id` as `card_id`
- **THEN** there is no `alias_shadows_column`, and no message names `card_id` as a column

#### Scenario: Stored documents are unchanged

- **WHEN** the widget of the first scenario is validated without `requireReason`, or a stored dashboard holding it is loaded
- **THEN** there is no `alias_shadows_column`, and the result is the same as before this change

#### Scenario: Existing answers still validate

- **WHEN** every committed scripted answer and alternative of `packages/evals/scripted` is validated with its dataset's schema and `requireReason`
- **THEN** none gives `alias_shadows_column`, and the three `.wrong.json` answers of design 3 each give it

#### Scenario: A relation key gets the right fix

- **GIVEN** the shop schema and the measured answer, a dimension `{ "field": "id", "alias": "customer_id" }` on `orders` joined to `customers`
- **WHEN** it is validated with `schema` and `requireReason`
- **THEN** the message is `This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".`, and it does not contain "else" or "pick an alias"

#### Scenario: A measure on a relation key

- **WHEN** a measure is `{ "agg": "count", "field": "id", "alias": "customer_id" }` on `orders`
- **THEN** the message begins `This reads orders.id.` and has the same fix

#### Scenario: A column that is not a relation key keeps the old message

- **WHEN** the dimension is `suppliers.name` as `country`, or `metrics.host` as `cluster`, or `addresses.country` as `city`, or `orders.id` as `status`
- **THEN** the message is the one of `alias-shadow-guard`, offering to rename the alias

#### Scenario: The repair of the qwen run

- **GIVEN** a scripted provider that answers the widget of the measured answer (as a DataTable with `customer_id` in `columns`), then the same widget with `{ "table": "customers", "field": "id", "alias": "customer_id" }`
- **WHEN** `generate` runs
- **THEN** the repair prompt holds the relation-key message and not "pick an alias", and the result is ok; a provider that answers `cust_id` instead is not tested, the message no longer leads there

#### Scenario: The self-join of the billed run

- **GIVEN** the shop schema and a model widget on `employees` with `"joins": [{ "table": "employees", "as": "manager" }]`, the measure `{ "agg": "count", "field": "id", "alias": "headcount" }` and the dimensions `{ "table": "manager", "field": "id", "alias": "manager_id" }` and `{ "table": "manager", "field": "name", "alias": "manager_name" }`, ordered by `headcount` desc, limit 50, in a DataTable with props and assumptions (Sonnet, `shop-headcount-per-manager`)
- **WHEN** it is validated with `schema` and `requireReason`
- **THEN** there is no `alias_shadows_column` and the widget is valid
- **AND** a scripted `generate` run that answers this widget is ok after one attempt

#### Scenario: Only the join's own id under its own name

- **GIVEN** the same widget
- **WHEN** the first dimension is `{ "table": "manager", "field": "id", "alias": "department_id" }`, or `{ "table": "manager", "field": "name", "alias": "manager_id" }`, or the join is `{ "table": "employees", "as": "boss" }` and the dimension is `{ "table": "boss", "field": "id", "alias": "manager_id" }`
- **THEN** each gives `alias_shadows_column` at that dimension's alias, as before this change (the join name is its `as`, else its table, and the alias must be that name plus `_id`, compared lowercased)

#### Scenario: The original bug still fails

- **WHEN** the dimension `{ "field": "id", "alias": "customer_id" }` on `orders` joined to `customers` (no `table`) is validated
- **THEN** it gives `alias_shadows_column` with the relation-key message, as in "A relation key gets the right fix"

### Requirement: The message for assumptions inside props

An `unknown_key` issue whose key is `assumptions` directly under a widget's `props` (path `<widget>/props/assumptions`) SHALL have the message `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".`. Its `code`, `path` and place in the order SHALL be unchanged, and every other `unknown_key` SHALL keep `Unknown key "<key>".`.

#### Scenario: The answer of the billed run

- **WHEN** a dashboard's KpiCard has `"props": { "title": "Number of leads", "format": "number", "decimals": 0, "variant": "default", "polarity": "neutral", "assumptions": ["Counts every lead in the leads table by its id, which is unique."] }` and no widget-level `assumptions` (Sonnet, `crm-total-leads`)
- **THEN** the issues hold `{ code: "unknown_key", path: "/widgets/0/props/assumptions" }` with the message above

#### Scenario: Other unknown keys

- **WHEN** a widget's `props` has the key `colour`, or `props.columns[0]` has the key `assumptions`
- **THEN** each message is `Unknown key "<key>".` as before

#### Scenario: The repair gets the message

- **GIVEN** a scripted provider that answers the dashboard above, then the same with `assumptions` beside `query`
- **WHEN** `generate` runs with `GENERATE_ATTEMPTS` 1
- **THEN** the repair prompt holds the new message and the result is ok

### Requirement: Model answers are checked without positions

This extends "Validator API and result shapes". `validateDashboard` and `validateWidget` SHALL take the option `positions: "order"`. With it, `layout_overlap` and `layout_out_of_bounds` SHALL NOT be reported; every other check runs as without it (the structure of `layout`, the sizes of "Sizes per component", the four rows of a LineChart with several measures, the pairing rule and everything that is not layout). Without the option, or with `positions: "grid"`, every check runs as before. The model package SHALL pass `positions: "order"` wherever it validates a model answer (`generate`, `repair`, a chat turn with outcome `changes` and its repair, `edit` and `edit-repair`), because the positions of an answer give only the order and the rows (`layout-rules` "A layout from the model" and "A widget added or changed later"). Every save that is not a model answer (`POST /dashboards`, `PUT /dashboards/:id`, `PUT /dashboards/:id/layout`) SHALL validate without it.

#### Scenario: An overlap in a model answer

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }`
- **WHEN** `validateDashboard` is called with `positions: "order"`, and without it
- **THEN** the first result is `ok`, and the second has the `layout_overlap` issue

#### Scenario: Outside the grid

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/layout/col` set to `4`
- **WHEN** `validateDashboard` is called with `positions: "order"`
- **THEN** there is no `layout_out_of_bounds` issue

#### Scenario: Sizes still count

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/h` set to `9`
- **WHEN** `validateDashboard` is called with `positions: "order"`
- **THEN** `errors` contains the `layout_too_large` issue

#### Scenario: A save by a person

- **WHEN** `PUT /api/v1/dashboards/:id` or `PUT .../layout` receives two widgets on the same cells
- **THEN** it is `422` `invalid_dashboard` with a `layout_overlap` issue

### Requirement: The sum_last measure

A measure MAY be `{ "agg": "sum_last", "field", "dateField", "alias" }` (optional `table`): `field` a number column, `dateField` a date or timestamp column of the same table. Every measure of such a query SHALL be `sum_last` with the same `dateField`; no `hour` bucket.

#### Scenario: A valid snapshot measure

- **WHEN** a LineChart has `sum_last` of `mrr_usd` with `dateField` `date` and the dimension `date` by `month`
- **THEN** the widget validates

#### Scenario: Missing or wrong date field

- **WHEN** `sum_last` has no `dateField`, or `dateField` names a text column
- **THEN** validation fails, at `/measures/0/dateField` for the first and with `type_mismatch` for the second

#### Scenario: Mixed with another measure

- **WHEN** a query has `sum_last` of `mrr_usd` and `sum` of `signups`
- **THEN** validation fails with `invalid_query` at `/measures/1/agg`

#### Scenario: Hour bucket

- **WHEN** the query has `sum_last` and a dimension bucketed by `hour`
- **THEN** validation fails with `invalid_query`

#### Scenario: Old widgets

- **WHEN** a dashboard saved before this change, with `sum` measures, is validated
- **THEN** it is valid and its measures mean what they meant
