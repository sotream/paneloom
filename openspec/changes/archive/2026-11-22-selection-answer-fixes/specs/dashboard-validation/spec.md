## MODIFIED Requirements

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
