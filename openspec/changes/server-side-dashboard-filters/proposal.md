## Why

A dashboard filter (a `Filter` widget) narrows the rows the browser already fetched (`narrow()` in `packages/frontend/src/canvas/widgets.tsx`), so it only affects a widget whose result contains the filter's column. A KPI on the same table has no such column in its result and silently ignores the filter: pick the plan "Pro" and the KPI still counts every plan. The person sees a filter that appears to apply and numbers that disagree with it.

## What Changes

- **The server applies dashboard filters.** `POST /api/v1/dashboards/:id/widgets/:widgetId/run` accepts an optional body `{ filters: [{ filterId, value }] }`. The client names only a Filter widget's id and the chosen value; the server reads the column, the control and the targets from the **stored** Filter widget, so the client never names a column.
- **Which widgets are affected.** A filter applies to a widget when the widget is one of the filter's targets (all non-Filter widgets when `targets` is not set), the filter's column exists in the widget's table in the introspected schema (even when it is not in the result), has a compatible type and is not hidden (Settings `redactColumns`, the default redaction pattern). The condition is added to the query spec as a normal bound filter before compiling, so it is read-only and the stored widget is never changed.
- **The result says what happened:** `dashboardFilters` `{ applied: [{ filterId, field, text }], skipped: [{ filterId, reason }] }` with the reasons `not_a_target`, `column_not_in_table`, `column_hidden`, `type_mismatch`.
- **Consistency.** The KPI comparison, the data notes, the data-quality facts and the other extras of the run use the same effective query; the Filter widget's own options query is unchanged (it never takes dashboard filters).
- **What is shown.** Query details keeps showing the widget's own filters, plus one row "Dashboard filter" ("Plan is Pro") when filters were applied; the SQL of a run is the SQL that ran. Copy for AI takes the same optional `filters` and adds the "Dashboard filter" line and the SQL with the condition.
- **Frontend.** `narrow()` is removed. A filter change re-runs the affected widgets with the filters, after a 300 ms debounce, cancelling runs still in flight. Widgets a chosen filter does not affect are marked (the designer is drawing the mark); "Applies to N of M widgets" comes from the runs.
- No prompt change, no model egress change, no billed run: filters never reach a model.

## Capabilities

### New Capabilities

- `dashboard-filters`: the run request, the validation, which widgets are affected, the result.

### Modified Capabilities

- `canvas` (see `add-app-frontend`): dashboard filters run on the server; re-runs; the unaffected mark.
- `query-details` (see `add-query-details-and-copy-for-ai`): the "Dashboard filter" row.
- `copy-for-ai` (see `add-query-details-and-copy-for-ai`): the same optional filters and line.

## Impact

- `packages/backend` (`src/api/dashboards.ts` run and copy routes, a new `src/api/dashboard-filters.ts`, `run-extras.ts` takes the effective widget, `openapi.ts`), `packages/data` (a shared hidden-column check), `packages/frontend` (`canvas/index.tsx`, `canvas/runs.ts`, `canvas/widgets.tsx`, `canvas/query-tab.tsx`, `api.ts`, `messages.ts`), tests, `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`.
- One run per affected widget per filter change; limits and budgets as today (see the design).
- No change to the dashboard contract, the catalog, the prompt, the compiler or the migrations.

## Out of scope

- OR conditions (a multiselect that includes "(No value)" together with values, see the design).
- A filter on a column of another table or a join; a filter on a derived field.
- Saving a filter choice in the dashboard or the browser; sharing a filtered view.
- Filter widgets that depend on each other (cascading options).
- Applying filters to Copy for AI automatically: the person's current choice is sent only when the Copy button is used on a filtered widget.
