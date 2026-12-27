## 1. Backend

- [x] 1.1 `packages/backend/src/api/run-extras.ts`: add `today?: string` (YYYY-MM-DD) to `ExtrasOptions`, default the UTC date of now. In `ownFacts`, when `n_max` is after today, send one more query: `max` of the series column with `q.filters` plus `{ field, table, op: "lte", value: today }`; on failure leave `until` out.
- [x] 1.2 Same file: count the trailing result buckets whose `lastDayOf` is `>= today` or `> until`; set `last`, and `lastCount` when 2 or more; add `lastCount?` to `RunFacts`. Keep the `first` rule.
- [x] 1.3 `packages/backend/test/run-extras.test.ts`: the three scenarios of "A bucket that today has not left is partial" with a fixed `today`, and "no additional query".

## 2. Frontend and design system

- [x] 2.1 `packages/frontend/src/types.ts`: add `lastCount?` to `partialBuckets`.
- [x] 2.2 `packages/design-system/src/line-chart.ts` (`segmentsOf`) and `LineChart.tsx` (partial prop, tooltip notes, threshold-breach exclusion): accept `lastCount`. `Sparkline.tsx` / `KpiCard.tsx`: a partial tail of N points.
- [x] 2.3 `packages/frontend/src/canvas/line-model.ts`, `money.ts` (`kpiComplete` drops all trailing partial rows but never the last remaining one; the "Partial <bucket>" note only when no complete row exists), `widgets.tsx`.
- [x] 2.4 `packages/frontend/src/messages.ts` (`partialNote`) and `canvas/data-notes.ts`: the plural texts.
- [x] 2.5 Tests: `design-system` line-chart segments for N = 2; `packages/frontend/test/kpi-partial.test.tsx` two partial buckets; `line-chart-widget.test.tsx` note text.

## 3. Check

- [x] 3.1 Run the `verify` skill and `pnpm -r typecheck`.
