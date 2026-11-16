## 1. Backend

- [ ] 1.1 `@paneloom/data`: the hidden-column check shared (`isHiddenColumn(table, name, hidden)`), used by `idLikeColumns`; tests
- [ ] 1.2 `dashboard-filters.ts`: body validation, conversion by column type, applicability (reasons in order), bound filters, texts; run route takes the body and returns `dashboardFilters`; `runExtras` on the effective widget; the Filter widget's run ignores filters
- [ ] 1.3 Copy route takes `filters`; `buildForAi` adds the "Dashboard filter" line; `openapi.ts`, `docs/api.md`
- [ ] 1.4 Tests: unit, and integration (select, multiselect, date range on a date and a timestamp column, a KPI whose result lacks the column, hidden column, not a target, wrong type, extras follow the filter, audit row and SQL, the stored widget unchanged); `test:integration` of the backend and the data package

## 2. Frontend

- [ ] 2.1 `api.ts`, `useRuns`: filters in the run, 300 ms debounce, abort of in-flight runs, re-run set (targets minus known skips), at most 4 at a time
- [ ] 2.2 Remove `narrow()` and `rowsFor`; the multiselect drops its blank option; "Applies to N of M widgets" from the runs; the interim "not affected" note
- [ ] 2.3 Query details "Dashboard filter" row; Copy with filters; messages; tests; `docs/ui.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build`
- [ ] 2.4 The designer's mark replaces the interim note
