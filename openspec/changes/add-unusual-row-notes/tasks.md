## 1. Detection (backend)

- [x] 1.1 Create `packages/backend/src/api/unusual.ts`: two functions over `adapter.compile` + `adapter.execute` (copy the `one()` helper pattern of `run-extras.ts`): rows after today (`count`, `min`, `max`, filter `{ op: "gt", value: <UTC today> }`), and nines (counts per value with `in` [9999 … 999999999] over the whole table, then `max` with `not_in`). Constants: at least 2 rows, at least 10 times. Skip hidden columns (`isHiddenColumn`).
- [x] 1.2 In `run-extras.ts` add `unusual` to `RunFacts` and fill it for non-Filter widgets (at most 1 date column, 2 number columns of avg/sum, base table only), after the existing facts, within `options.deadline`.
- [x] 1.3 In `run-extras.ts` compute `ids` (repeats) also when a measure is `sum` or `count_distinct`.
- [x] 1.4 Add `unusual` to the run result schema in `openapi.ts` if run results are described there, and to the types in `packages/frontend/src/types.ts`.

## 2. Notes (frontend)

- [x] 2.1 Add the note texts to `packages/frontend/src/messages.ts` and an `unusualNotes(widget, result)` to `canvas/data-notes.ts` (noun: `tableNoun`), placed after the partial note, outside `MAX_QUALITY`.
- [x] 2.2 Check a KpiCard and a chart at minimum size with the extra note (`noted.tsx` collapses; no overflow).

## 3. Tests and checks

- [x] 3.1 Unit tests for the detection rules (boundaries: today, 1 row, 9.9 times, hidden column) and the note texts; a repeats test for a sum.
- [x] 3.2 Run the `verify` skill and `pnpm -r typecheck`.
