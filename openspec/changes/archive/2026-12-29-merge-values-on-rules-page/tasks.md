## 1. Store

- [x] 1.1 `packages/backend/migrations/<next>_value_rule_previous.sql`: `ALTER TABLE value_rules ADD COLUMN previous jsonb;` plus the upgrade fixture and test as `packages/backend/test/fixtures/upgrade/README.md` says
- [x] 1.2 `packages/backend/src/api/value-rules.ts` and `findings.ts`: every other `UPDATE value_rules SET "values"` also sets `previous = NULL`

## 2. API

- [x] 2.1 `value-rules.ts`: `GET .../merge-options` (read with `readValues`; count all dashboards of the source that read the column, extend `dashboardsReading` in `findings.ts`, `exceptId` optional)
- [x] 2.2 `value-rules.ts`: `POST .../merge` (name check via `nameTaken`, lock the source row) and `POST .../unmerge`; `with` is a list; `canUndo` and `merged` in `ruleView`; select `previous`; store `absorbed` and `raw` in `previous`
- [x] 2.3 Register the three routes in `packages/backend/src/auth/roles.ts` (editor), `api/grants.ts`, `api/openapi.ts`; document in `docs/api.md`
- [x] 2.4 Integration tests in `packages/backend/test/value-rules.integration.test.ts` for each scenario

## 3. Chat

- [x] 3.1 `findings.ts` `lookup`: expand a typed value held by a rule to all the rule's spellings; tests in `value-merge.integration.test.ts`

## 4. Frontend

- [x] 4.1 `packages/frontend/src/api.ts`, `types.ts`: the three calls, `canUndo`, `merged`
- [x] 4.2 `packages/design-system/src/Dialog.tsx` and its CSS: a 440 px two-step type, if none fits; story and test (none needed: the existing 440 px `webhook` type fits)
- [x] 4.3 New `packages/frontend/src/screens/merge-values-dialog.tsx`: steps 1 and 2 with `FilterOption` rows, the effect line, `Back`
- [x] 4.4 `screens/value-rules-list.tsx`: `Merge with…` and divider in the row's `Menu`, `Undo merge` before `Edit name`, the "Merged with" lines, the "merge them" link under the row
- [x] 4.5 Frontend tests; keyboard and screen-reader names of the new actions

## 5. Check

- [x] 5.1 `pnpm check`, `pnpm -r typecheck`, integration tests with a database, tester browser suites with `A11Y_BROWSER`
