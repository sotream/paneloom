## 1. Catalog

- [x] 1.1 `describeQuery` with tests (each measure kind, bucket dimensions, every filter operator, period from a date or bucket filter, no filters, sort, limit, an empty query)
- [x] 1.2 Optional `assumptions` in the widget schema; regenerate the JSON schemas; tests (count, length, safe-text rule, unknown values, old dashboards still valid at version 1)

## 2. Backend

- [x] 2.1 Migration `0005`: `request` and `widget_id` on `dashboard_versions`; record them on generate and AI edit; tests
- [x] 2.2 Pure text builders: parameters filled in, human names, schema without redacted columns, `forAi` and `sql`; tests (every parameter type, quote doubling, the CSV schema qualifier, redacted columns, viewer versus editor, no sample values with `includeSamples` on)
- [x] 2.3 `POST .../widgets/{widgetId}/copy` with roles, 404s, OpenAPI; integration test against a real database (nothing is executed on the source)

## 3. Docs

- [x] 3.1 `docs/api.md`, `docs/catalog.md`, `docs/security.md` (what the copy holds and leaves out), `CHANGELOG.md`; `pnpm check` and `pnpm build` pass
