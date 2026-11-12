## Context (verified in the repository)

- `formatValue(v, "currency", { decimals, unit })` (`packages/frontend/src/charts/format.ts`) returns `<unit> <number>` when a unit is given and the plain number otherwise; the number uses `toLocaleString("en-US")` with 0 to 2 fraction digits (or `decimals`).
- The KPI card (`canvas/widgets.tsx`), the bar chart (`yFormat`), the line chart's value axis and the table's `currency` columns call it; `unit` is a prop of the KPI card only.
- `sources` has `id`, `key`, `name`, `type`, `config_ciphertext`, `pg_schema`, `dataset_id`, `dataset`, `created_at`. Routes: `GET/POST /sources`, `POST /sources/csv`, `GET/DELETE /sources/:id`, `GET /sources/:id/schema`. There is no update route. `sourceView` is what the API and the Sources screen read. Only an admin may create or delete a source.
- A run result has no source information; the canvas holds only `id`, `version` and `dashboard` of a dashboard.

## Decisions

1. **Where it is stored.** `sources.currency text NULL` (migration `0009_source_currency.sql`), a check that it is `NULL` or three upper-case ASCII letters. An upgrade fixture generation `store-0008-v2.sql` covers it (the repository rule). Existing sources have none.
2. **What is valid.** An ISO 4217 alphabetic code that `Intl.supportedValuesOf("currency")` knows (the server's own list, the same one the browser's `Intl` uses for names). The server validates against it; anything else is 400 `invalid_request` at `/currency`. `null` (or absence) means none.
3. **API.**
   - `POST /sources` and `POST /sources/csv` accept an optional `currency` (the CSV route takes it as the query parameter `currency` beside `key` and `name`).
   - New `PATCH /api/v1/sources/:id`, admin only, body `{ currency: <code> | null }` (the one field that can change; an unknown key is 400), answers the updated source view; an unknown id is 404 `source_not_found`. It is the first update route of a source and is deliberately that narrow.
   - `sourceView` (and so every route that returns a source) gains `currency: string | null`.
   - The change is written to the structured log (`source currency changed`, source id, code, actor id) and nowhere else; there is no audit row (the audit table records runs).
   - `docs/api.md` and `openapi.ts` list the route and the field; the permission table gets `PATCH /api/v1/sources/:id: A`.
4. **How the widgets get it: on the run result.** The run route adds `currency` (the source's code, or `null`) to its result. Every widget is drawn from a run result, so the KPI, the charts and the table need no extra request and no knowledge of the source; a change of the source's currency shows at the next run. (Alternatives rejected: a source fetch per canvas, or a `sourceId` plus currency on the dashboard view; both add a request and a place that can go stale.)
5. **Formatting.** `formatValue(v, "currency", { decimals, unit, currency })`:
   - a `unit`, when the widget has one, wins: `<unit> <number>` as today (the widget's explicit choice overrides the source);
   - else a `currency` makes `new Intl.NumberFormat("en-US", { style: "currency", currency, ... })`, so the symbol, the grouping and the default number of fraction digits of that currency are used ("$1,344,500.00", "€1,344,500.00", "¥1,344,500"); an explicit `decimals` sets both the minimum and the maximum digits;
   - else the plain number, as today.
   The value axis of a line chart, where many ticks are drawn, uses the same format with no fraction digits so that the ticks stay short ("$1,000"), unless the values are below 1,000 where it keeps the fraction digits. Tooltips, notes and "Show all" tables use the full format.
6. **Where it applies.** Only values whose format is `currency`: a KPI card or a chart with `format` / `yFormat` `currency`, and a table column of type `currency`. A `number` or `percent` format is untouched. A `delta` cell is a change, not an amount, and is untouched.
7. **The Sources screen.** The add-source form (PostgreSQL and CSV) gets an optional "Currency" select; each source in the list and in its overview gets a "Currency" select for an admin that saves at once with `PATCH`. The options are "None" and every code of `Intl.supportedValuesOf("currency")` shown as `<code> · <name>` (`Intl.DisplayNames`, English), so no list is hard-coded. A short help line says "Used to format money values in this source's widgets. A widget's own unit wins." A non-admin sees the value as text and no control. A failure keeps the old value and says so with the existing generic error.
8. **Copy for AI and the model.** Unchanged: the currency is a display setting. It is not in `forAi`, the schema block or `describeEgress`.
9. **Tests.** Backend: the migration (upgrade fixture), the field on every source route, create with and without a currency (and an invalid code), `PATCH` (admin only, the code, `null`, an unknown key, an unknown source), the run result carries it. Frontend: `formatValue` for each case (unit wins, currency, none, `decimals`, a zero-decimal currency, the axis), the KPI, the bar chart, the line axis and the table with a source currency, and the Sources screen (add form, the select, a failure, a non-admin).

## Risks / Trade-offs

- A widget whose `unit` already says the currency keeps that text; two sources of truth is what "unit overrides" means and was the designer's call.
- A run result that predates a currency change shows the old one until the next run (a canvas reload runs every widget).
- `Intl` support for a rare code depends on the Node and browser versions; the server's list is the gate, and the browser formats what it knows (an unknown code falls back to the plain number in the frontend).

## Open questions

- For the designer: the options of the Currency select (every ISO code, as specced, or a short list of common codes first).
