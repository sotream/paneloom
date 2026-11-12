## Why

Three things a person cannot tell from a widget today, found with the designer:

1. **An empty result** shows a fixed "No rows for this period" and a fixed "Widen to last 90 days" in the shell (the canvas does not even use the shell state yet: it draws "No data for this widget."). It does not say what was asked or what the data holds.
2. **Partial buckets** at the edges of a time series (a first week that starts mid-week, a last month that is not over) look like a drop in the trend.
3. **Missing values** in a measure ("110 of 150 leads have no amount") make a sum or an average look complete when it is not.

## What Changes

- **Empty state** (no new widget state): the existing `empty` shell state gets a title that names the condition ("No leads from 1 to 28 Feb 2025"), a subline with the data bounds ("Data covers Jan–Mar 2026") and an action "Change period". The bounds come from one extra read-only aggregate query, run only when the result is empty and the query has a period. `WidgetShell` gets `emptyTitle` and `emptyAction`.
- **Run result** (backend): three optional fields, each from at most one extra read-only aggregate query per run, never failing the run: `dataBounds` (empty result with a period), `partialBuckets` (a time series), `missing` (sum or avg of a field with missing values).
- **Notes** (frontend): "The first and last weeks may be partial" under a time series (no chart marker yet: it waits for the designer's LineChart design), and "<missing> of <total> <noun> have no <field>" as the KPI note and as a DataNote under a chart or table.
- **Choices**: a derived "Period" row in the Query tab, which is where "Change period" leads.
- Outliers are out of scope (after the MVP). No prompt change.

## Capabilities

### Modified Capabilities

- `widget-states` (see `add-theme-tokens-and-widget-states`): the text rule of `empty`.
- `widget-shell`: `emptyTitle` and `emptyAction` props.
- `widget-run` (new name for the run route of `add-app-backend`): the three optional fields and the extra queries.
- `data-notes` (new name): the partial-bucket note and the missing-values note.
- `widget-inspector` (see `query-choices`): the Period row.

## Impact

- `packages/catalog` (`describe-query.ts` or a new `empty-text.ts`: `emptyTitle`, the date and noun wording; `reading.ts`: `choiceRows` gets an opt-in Period row), `packages/backend` (`api/dashboards.ts` run route, a small `api/run-extras.ts`, `openapi.ts`, `docs/api.md`, tests), `packages/design-system` (`WidgetShell`, stories, tests), `packages/frontend` (`canvas/index.tsx`, `canvas/widgets.tsx`, `charts/Charts.tsx`, `canvas/query-tab.tsx`, `types.ts`, `messages.ts`, tests), `docs/ui.md`, `docs/api.md`, `CHANGELOG.md`.
- Up to one more small query against the source per run of a widget that needs it, with the run's own timeout, row limit and cancel signal.

## Out of scope

- A chart marker for partial buckets; outliers; counting the extra queries against the budget as separate runs.
- A "Widen to last 90 days" action (replaced by "Change period").
- Partial buckets for the KPI card's sparkline (open question).
