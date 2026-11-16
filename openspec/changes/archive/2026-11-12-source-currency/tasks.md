## 1. Backend

- [ ] 1.1 Migration `0009_source_currency.sql`, upgrade fixture generation `store-0008-v2.sql` and its test; `sourceView` and `SourceRow` carry `currency`; migration-count expectations in the tests that list them
- [ ] 1.2 `POST /sources` and `POST /sources/csv` accept `currency`; `PATCH /sources/:id` (admin only); validation against `Intl.supportedValuesOf("currency")`; the log line; permission table, `openapi.ts`, `docs/api.md`; tests of decision 9
- [ ] 1.3 The run result carries `currency`; a test

## 2. Frontend

- [ ] 2.1 `formatValue` with `currency` (precedence of decision 5), the KPI, bar, line axis and table use the run result's `currency`; tests
- [ ] 2.2 The Sources screen: the Currency select in the add form and per source (admin saves at once, others read), `api.ts`, `types.ts`, `messages.ts`; tests

## 3. Closing

- [ ] 3.1 `docs/ui.md`, `docs/catalog.md` (the `currency` format), `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; `test:integration` of the backend and data packages pass; the work may be split into two pull requests (backend, frontend)
