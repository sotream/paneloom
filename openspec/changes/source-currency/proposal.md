## Why

A widget with `format` "currency" shows a plain number unless it carries a `unit`: "Total pipeline" reads 1,344,500. The unit is a free text the model may or may not write, and a source's money has one currency that an admin knows.

## What Changes

- A source gets an optional **currency**, an ISO 4217 code (`USD`, `EUR`, `UAH`), set by an admin in Sources (on creation and later) and through the API.
- The run result carries the source's currency. **KPI, bar, line axis and table currency values** are formatted with `Intl.NumberFormat` in that currency. A widget's `unit` still overrides it. With neither, today's plain number stays.
- No prompt change, no change to the dashboard version or the widget props.

## Capabilities

### Modified Capabilities

- `sources-api` (see `add-app-backend`): the `currency` field, `PATCH /sources/:id`.
- `widget-run` (see `empty-results-and-data-notes`): `currency` on the run result.
- `number-formats` (new name): currency formatting and its precedence.
- `sources-screen` (new name for the Sources screen of `add-app-frontend`): the Currency field.

## Impact

- `packages/backend` (migration `0009_source_currency.sql` and an upgrade fixture generation `store-0008-v2.sql`, `api/sources.ts`, `api/store.ts`, `api/dashboards.ts` run route, `auth/roles.ts`, `openapi.ts`, `docs/api.md`, tests), `packages/frontend` (`charts/format.ts`, `canvas/widgets.tsx`, `canvas/data-widgets.ts`, `charts/Charts.tsx`, `screens/Sources.tsx`, `api.ts`, `types.ts`, `messages.ts`, tests), `docs/ui.md`, `docs/catalog.md` (the `currency` format), `CHANGELOG.md`.

## Out of scope

- A currency per widget, per column or per dashboard; conversion between currencies; a currency symbol written by the model; locale other than English formatting.
- A currency in the prompt or in Copy for AI (it is a display setting, not a fact the model needs).
