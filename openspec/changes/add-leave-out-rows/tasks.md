Needs `add-unusual-row-notes` merged.

## 1. Store and compiler

- [x] 1.1 `packages/backend/migrations/0033_row_rules.sql` (take the next free number): table `row_rules` as `specs/row-rules` says, unique on (source, table, column, test, value); add `propose_rows`, `rows_decided` to the `dashboard_messages.outcome` check (see `0028_value_rules.sql`). Add the upgrade fixture as the earlier ones in `packages/backend/test/fixtures/upgrade/`.
- [x] 1.2 `packages/data/src/types.ts`: `Schema.leaveOuts?: { table, column, after?: string, not?: number[] }[]`. `compile.ts`: add the conditions to both `WHERE` builders (normal and `sum_last`); PostgreSQL and MySQL tests, and SQL unchanged without entries. Check `check-sql.ts` accepts the form.

## 2. Backend

- [x] 2.1 `src/api/row-rules.ts`: load, activity texts, `GET`/`DELETE` routes with `rows` and `dashboards` (copy `value-rules.ts`), register in `index.ts`, `openapi.ts`, `auth/roles.ts`.
- [x] 2.2 In `withValueRules` (`value-rules.ts`) also set `leaveOuts` (`after` = UTC today). Not in `withPromptRulesOf`. Grep every caller of `withValueRules` and check the result.
- [x] 2.3 `src/api/row-findings.ts`: make the finding with `unusual.ts` (deadline as `FINDING_DEADLINE_MS`), call it in `chat.ts` where `findingAfterTurn` returns nothing; routes `POST …/chat/rows` and `GET …/chat/rows/:messageId` (total, 20 rows, column order; mirror `findingRoutes`); on history read add the row totals and `others`.
- [x] 2.4 `chat.ts`: strip values from a stored row finding of a hidden column, as for spelling findings.
- [x] 2.5 `dashboards.ts` revert: where `undoMerge` runs, also delete the row rules of that version.
- [x] 2.6 `run-extras.ts`: for active leave-outs of the widget's table, count the matching rows with `leaveOuts` removed from the schema; report `unusual` entries with `leftOut: true`.

## 3. Frontend

- [x] 3.1 `chat/panel.tsx`: the card (add a variant with header texts and a sentence in design-system `FindingCard.tsx` with a story), the 1040 px `Show rows` dialog (`Dialog` width, `DataTable`, sticky first column, footer `Keep`/`Exclude`), picks, result and Undo; `types.ts`, `api.ts`.
- [x] 3.2 `canvas/data-notes.ts`: the "excluded" texts.
- [x] 3.3 `screens/SourceOverview.tsx`: the "Excluded rows" table and the `Include again` confirm dialog (follow `value-rules-list.tsx`).

## 4. Checks

- [x] 4.1 Tests per scenario; `NULL` rows stay; Undo restores counts.
- [x] 4.2 `verify` skill, `pnpm -r typecheck`, UI suites with `A11Y_BROWSER`.
