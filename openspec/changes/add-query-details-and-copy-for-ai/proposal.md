## Why

The designer's widget inspector (Figma, 2026-11-08) has a Query tab with three things the app cannot give today:

- **Query details**: what a widget measures, over which period, with which filters, grouped and sorted how. Today a person can only read SQL.
- **Assumptions**: how the model read the request ("latest month = Nov 2026", "higher is better").
- **Copy for AI** and **Copy SQL**: a text a person can paste into another AI tool, with the request, the widget, its SQL with the parameters filled in and the schema under the source's human name, never data.

The details of a query are facts of the query and need no model. Assumptions are the model's reading and need a field in the contract. Copy for AI needs two things the backend does not keep: the request text and a SQL text with the parameters filled in.

## What Changes

- **`describeQuery`** in the catalog package: a pure function from a widget's query to a list of plain lines (source, period, filters, aggregation, grouping, sort, limit). No model, no database.
- **`assumptions`**: an optional list of short sentences on every widget, written by the model only. The prompt does not change in this change, so the model does not write them yet; the field, its validation and its display data exist.
- **The request is kept**: a generation's request text and an edit's instruction are stored with the dashboard version (`request`, `widget_id`).
- **Copy endpoint**: `POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` returns two texts, `forAi` and `sql`, built on the server from the stored dashboard. It compiles the query, runs nothing and reads no row.
- **SQL with parameters filled in** and **the source's human name instead of the technical schema name**, by pure, tested functions.

## Capabilities

### New Capabilities

- `query-details`: `describeQuery`.
- `widget-assumptions`: the `assumptions` field.
- `copy-for-ai`: stored requests, the copy endpoint and the two texts.

### Modified Capabilities

None.

## Impact

- `packages/catalog` (`describeQuery`, `assumptions` in the widget schema, generated JSON schema), `packages/backend` (migration `0005`, version recording, the copy route, OpenAPI, text builders), `docs/api.md`, `docs/catalog.md`, `docs/security.md`, `CHANGELOG.md`.
- No frontend change (the inspector is the designer's design, then its own change) and no prompt change.

## Out of scope

- The inspector panel and its tabs.
- Telling the model to write assumptions (a prompt change needs the measured eval in `docs/model.md`).
- Showing assumptions or the request to a viewer-role user (see the design).
