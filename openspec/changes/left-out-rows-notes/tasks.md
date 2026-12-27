## 1. Backend (`packages/backend/src/api/run-extras.ts`)

- [x] 1.1 Add `cleaningFilters(query)` (filters `gte`/`gt` with value 0 on a field and table that a `sum`, `avg` or `sum_last` measure reads). Run the first aggregate (`missing`, `repeats`) with the other filters. Leave the `nonPositive` query as it is.
- [x] 1.2 For the first two cleaning filters send one count each (other filters plus `lt 0`, or `lte 0` for `gt`) and set `RunFacts.leftOut`.
- [x] 1.3 For `sum_last`: a grouped query with measures `count` and `count(field)`, dimensions = the widget's plus `{ field: dateField, bucket: "day" }` as a new alias, ordered by it descending, limit 10000. Keep the latest day per result row, sum the gaps, set `missing` with `days`. For a `KpiCard` with a bucket keep only the shown bucket (skip the partial last one).
- [x] 1.4 Tests in `packages/backend/test/run-extras.test.ts` for each scenario of the widget-run delta; one integration case in `run-extras.integration.test.ts` for `sum_last` gaps.

## 2. Frontend

- [x] 2.1 `packages/frontend/src/types.ts`: `leftOut`, `missing[].days`.
- [x] 2.2 `packages/frontend/src/messages.ts`: `leftOutNote`, new `nonPositiveNote`, `missingNote` with singular and days.
- [x] 2.3 `packages/frontend/src/canvas/data-notes.ts`: labels via `labelOfField` else `inSentence(humanColumn(field))` (drop a `table.` prefix), order and cap. Remove the `tableNoun` use.
- [x] 2.4 Update `packages/frontend/test/empty-and-notes.test.tsx` and add the new texts.

## 3. Check

- [x] 3.1 Run the `verify` skill and `pnpm -r typecheck`.
