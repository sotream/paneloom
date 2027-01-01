# dashboard-description Specification

## Purpose
TBD - created by archiving change add-catalog-and-validator. Update Purpose after archive.

## Requirements

### Requirement: Shapes

`dashboardSchema`, `widgetSchema` and `querySpecSchema` (zod schemas exported by `@paneloom/catalog`) SHALL describe these shapes. Every object SHALL be strict: a key that is not listed is an error. No default value is ever applied.

- `Dashboard`: `{ version: 1, title: string (1 to 120 characters), widgets: Widget[] (0 to 24 items) }`.
- `Widget`: `{ id, component, props, query, layout, confidence }`, all required. `id` matches `^[a-z0-9][a-z0-9_-]{0,39}$`. `component` is one of the names in `componentNames`. `props` depends on `component` (spec `component-catalog`). `layout` is `{ col, row, w, h }`, integers, `col` 0 to 11, `row` 0 to 199, `w` 1 to 12, `h` 1 to 40. `confidence` is a number from 0 to 1 inclusive.
- `QuerySpec`: `{ source, table, measures, dimensions, filters, orderBy, limit }`, all required. `source` and `table` are strings of 1 to 128 characters. `measures` has 0 to 12 items, `dimensions` 0 to 12, `filters` 0 to 20, `orderBy` 0 to 4. `limit` is an integer from 1 to 10000.
- `Measure`: `{ agg, field?, alias }`. `agg` is one of `count`, `count_distinct`, `sum`, `avg`, `min`, `max`. `field` (string, 1 to 128 characters) is optional for `count` only and required for every other `agg`. `alias` matches `^[a-z][a-z0-9_]{0,62}$`.
- `Dimension`: `{ field, alias, bucket? }`. `bucket` is one of `hour`, `day`, `week`, `month`, `quarter`, `year`.
- `Filter` (a condition in `QuerySpec.filters`, not the `Filter` component) is exactly one of: `{ field, op, value }` with `op` in `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `starts_with` and `value` a scalar; `{ field, op, value }` with `op` in `in`, `not_in` and `value` an array of 1 to 100 scalars; `{ field, op: "between", value }` with `value` an array of exactly 2 scalars; `{ field, op }` with `op` in `is_null`, `is_not_null` and no `value`. A scalar is a string (0 to 200 characters), a finite number or a boolean. `null` is not a scalar.
- `OrderBy`: `{ by, dir }`, `by` matches the alias pattern, `dir` is `asc` or `desc`.

#### Scenario: The reference dashboard is valid

- **WHEN** `dashboardSchema.safeParse` is called with `EXAMPLE_DASHBOARD` (defined below)
- **THEN** it succeeds

#### Scenario: Unknown key

- **GIVEN** `EXAMPLE_DASHBOARD` with the key `"colour": "red"` added to `/widgets/0`
- **WHEN** `dashboardSchema.safeParse` is called
- **THEN** it fails

#### Scenario: No defaults

- **GIVEN** `EXAMPLE_DASHBOARD`
- **WHEN** `dashboardSchema.parse` is called
- **THEN** the result deep-equals `EXAMPLE_DASHBOARD` (nothing added, nothing removed)

#### Scenario: Measure without field

- **GIVEN** a measure `{ "agg": "sum", "alias": "total" }`
- **WHEN** `querySpecSchema` validates a query containing it
- **THEN** it fails; the same measure with `"agg": "count"` succeeds

#### Scenario: Filter forms

- **WHEN** conditions `{ "field": "stage", "op": "in", "value": ["new", "won"] }`, `{ "field": "amount", "op": "between", "value": [1, 10] }` and `{ "field": "closed", "op": "is_null" }` are validated
- **THEN** all three succeed; `{ "field": "amount", "op": "between", "value": [1, 2, 3] }`, `{ "field": "closed", "op": "is_null", "value": true }`, `{ "field": "stage", "op": "in", "value": [] }`, `{ "field": "stage", "op": "eq", "value": null }` and `{ "field": "stage", "op": "like", "value": "a%" }` all fail

#### Scenario: Ranges

- **WHEN** `limit` is `1` or `10000`, `confidence` is `0` or `1`, `layout.col` is `0` or `11`
- **THEN** validation of that field succeeds; `limit` `0`, `10001`, `1.5`; `confidence` `-0.01`, `1.01`; `layout.col` `12`, `-1`, `0.5` fail

#### Scenario: Limits on counts

- **WHEN** a dashboard has 24 widgets, and another has 25
- **THEN** the first passes the structural check on `widgets` and the second fails it

### Requirement: Text safety

Every string anywhere in a dashboard description SHALL be rejected if it contains any of: a code point from U+0000 to U+001F, U+007F, U+2028, U+2029, U+200B to U+200D, U+FEFF, U+202A to U+202E, U+2066 to U+2069. All other characters are allowed, including spaces, quotes, `<`, `>` and non-Latin scripts. `title` and every other text field SHALL be single-line plain text.

#### Scenario: Control characters

- **WHEN** a dashboard `title` is `"A\nB"`, `"A\u0000B"`, `"A‮B"`, `"A​B"` or `"﻿A"`
- **THEN** `dashboardSchema.safeParse` fails for each

#### Scenario: Ordinary text

- **WHEN** a dashboard `title` is `"Sales <Q1> \"net\" 売上 ñ"`
- **THEN** it passes the structural check unchanged

#### Scenario: Filter values

- **WHEN** a condition `{ "field": "name", "op": "eq", "value": "O'Brien; DROP TABLE x" }` is validated
- **THEN** it passes the structural check (text is data, never interpreted) and `{ ..., "value": "a\tb" }` fails

### Requirement: Reference fixtures

The package SHALL ship, as test fixtures, `packages/catalog/fixtures/v1/crm-overview.json` equal to `EXAMPLE_DASHBOARD` and `packages/catalog/fixtures/source-schema.crm.json` equal to `EXAMPLE_SCHEMA`, both defined below. The scenarios of the other specs in this change refer to these two values by name.

`EXAMPLE_DASHBOARD`:

```json
{
  "version": 1,
  "title": "CRM overview",
  "widgets": [
    {
      "id": "leads-total",
      "component": "KpiCard",
      "props": { "title": "Leads", "format": "number" },
      "query": {
        "source": "crm", "table": "leads",
        "measures": [{ "agg": "count", "alias": "lead_count" }],
        "dimensions": [], "filters": [], "orderBy": [], "limit": 1
      },
      "layout": { "col": 0, "row": 0, "w": 3, "h": 2 },
      "confidence": 0.95
    },
    {
      "id": "leads-per-month",
      "component": "LineChart",
      "props": { "title": "Leads per month", "yFormat": "number" },
      "query": {
        "source": "crm", "table": "leads",
        "measures": [{ "agg": "count", "alias": "lead_count" }],
        "dimensions": [{ "field": "created_at", "bucket": "month", "alias": "month" }],
        "filters": [],
        "orderBy": [{ "by": "month", "dir": "asc" }],
        "limit": 120
      },
      "layout": { "col": 3, "row": 0, "w": 9, "h": 4 },
      "confidence": 0.9
    },
    {
      "id": "leads-by-stage",
      "component": "BarChart",
      "props": { "title": "Leads by stage", "variant": "horizontal" },
      "query": {
        "source": "crm", "table": "leads",
        "measures": [{ "agg": "count", "alias": "lead_count" }],
        "dimensions": [{ "field": "stage", "alias": "stage" }],
        "filters": [{ "field": "created_at", "op": "gte", "value": "2026-01-01" }],
        "orderBy": [{ "by": "lead_count", "dir": "desc" }],
        "limit": 20
      },
      "layout": { "col": 0, "row": 4, "w": 6, "h": 3 },
      "confidence": 0.85
    },
    {
      "id": "recent-leads",
      "component": "DataTable",
      "props": { "title": "Recent leads", "pageSize": 10 },
      "query": {
        "source": "crm", "table": "leads",
        "measures": [],
        "dimensions": [
          { "field": "name", "alias": "name" },
          { "field": "stage", "alias": "stage" },
          { "field": "created_at", "alias": "created" }
        ],
        "filters": [],
        "orderBy": [{ "by": "created", "dir": "desc" }],
        "limit": 100
      },
      "layout": { "col": 6, "row": 4, "w": 6, "h": 4 },
      "confidence": 0.8
    }
  ]
}
```

`EXAMPLE_SCHEMA` (a `SourceSchema`):

```json
{
  "sources": {
    "crm": {
      "tables": [
        {
          "name": "leads",
          "columns": [
            { "name": "id", "type": "number" },
            { "name": "name", "type": "text" },
            { "name": "stage", "type": "text" },
            { "name": "amount", "type": "number" },
            { "name": "created_at", "type": "timestamp" },
            { "name": "closed", "type": "boolean" }
          ]
        }
      ]
    }
  }
}
```

#### Scenario: Fixtures match the spec

- **WHEN** the two fixture files are read
- **THEN** they deep-equal `EXAMPLE_DASHBOARD` and `EXAMPLE_SCHEMA` above

#### Scenario: Example validates fully

- **WHEN** `validateDashboard(EXAMPLE_DASHBOARD, { schema: EXAMPLE_SCHEMA })` is called
- **THEN** the result is `{ ok: true, value }` with `value` deep-equal to `EXAMPLE_DASHBOARD`

### Requirement: The model's reading of a period

A widget other than a Filter MAY carry `periodReading` `{ said, chose }`, each 1 to 40 characters of text, that a model writes when the request names a period that can be read in more than one way: `said` quotes the person's words and `chose` is the reading ("February" and "2025"). Only a model writes it. It SHALL be validated as text like the other model-written fields (no instruction, no control characters) and SHALL NOT carry a value from the data. A person's change of the period in the Query tab SHALL remove it from that widget. Its absence SHALL change nothing.

#### Scenario: A reading

- **WHEN** a widget has `periodReading: { said: "February", chose: "2025" }`
- **THEN** it is valid

#### Scenario: Too long

- **WHEN** `said` has 41 characters
- **THEN** the widget is invalid with the issue at `/periodReading/said`

#### Scenario: A person changes the period

- **WHEN** a person saves a new period for the widget
- **THEN** the saved widget has no `periodReading`

### Requirement: A widget can name its unasked filters

A widget SHALL accept an optional `unasked`: distinct indexes of its `query.filters`, each below their number, at most 20. Only code SHALL write it; what a model answers in it SHALL be dropped. It SHALL NOT be pinnable or sent to a model. An absent key means that nothing is known. The key is additive: the dashboard version does not change.

#### Scenario: A valid mark

- **WHEN** a widget with two filters has `unasked` `[1]`
- **THEN** it validates at the present version

#### Scenario: An index with no filter

- **WHEN** a widget with two filters has `unasked` `[2]` or `[1, 1]`
- **THEN** validation fails and names `/unasked`

#### Scenario: The prompt does not change

- **WHEN** a chat prompt is built for a dashboard with the key and for the same one without it
- **THEN** both prompts are equal
