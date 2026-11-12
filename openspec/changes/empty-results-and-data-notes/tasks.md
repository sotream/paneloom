## 1. Catalog

- [ ] 1.1 `emptyTitle(query)` and the short date, range and noun wording; `choiceRows(widget, { period: true })` adds the derived Period row; tests (period only, none, other conditions, the cap, equal ends, month and year edges)

## 2. Backend

- [ ] 2.1 `api/run-extras.ts`: the bounds query for an empty result with a period, and the one query for a time series' bounds and the sum/avg counts; the partial rule (UTC, day granularity, week to year only); `dataBounds`, `partialBuckets` and `missing` on the run result; failure of the extra query leaves the fields out; same timeout, limit and signal; `openapi.ts`, `docs/api.md`
- [ ] 2.2 Tests: an empty result with a period (bounds), without a period (none), a time series with partial edges and with full ones, an hour or day bucket, a truncated result, sum/avg with and without missing values, a min/max measure, an extra query that times out leaves the result intact, the main SQL unchanged, `test:integration` of the backend and the data package

## 3. Design system

- [ ] 3.1 `WidgetShell` `emptyTitle` and `emptyAction` (default unchanged); stories and tests

## 4. Frontend

- [ ] 4.1 The canvas sets the shell state `empty` for an empty run, with the title, the subline and "Change period"; "Change period" opens the Query tab at the Period row (focus on its Change button, or its text for a viewer); a dashboard-filter-narrowed empty keeps its inline text
- [ ] 4.2 The partial-bucket DataNote and the missing-values note (KPI `note`; DataNote under a chart or table); messages; tests for each and for no note when `missing` is empty
- [ ] 4.3 `docs/ui.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; the work may be split into reviewable pull requests (catalog and backend, design system, frontend)
