## 1. Backend

- [x] 1.1 `packages/backend/src/api/value-rules.ts`: add `nameTaken` (rules in design.md, key is `variantKey` from `@paneloom/data`) with a unit test in `packages/backend/test/value-rules-name.test.ts`
- [x] 1.2 Same file, `PATCH`: when the name changes, read the column with `readValues` (as `rowCounts` does) and apply `nameTaken` under `SELECT 1 FROM sources ... FOR UPDATE`; throw `409 name_taken`, `422 source_unreachable` / `column_too_large` / `column_hidden`
- [x] 1.3 `packages/backend/src/api/findings.ts`, pick: check changed `names` with `nameTaken`, and reject equal names within one pick
- [x] 1.4 `findings.ts`: extract the `add` branch into `extendRule`; in the `merge` branch call it for a group whose name a rule has (by key); store `added` as a list and make `undoMerge` accept both forms; answer texts per spec
- [x] 1.5 `packages/backend/src/api/openapi.ts` and `docs/api.md`: the new codes
- [x] 1.6 Integration tests in `packages/backend/test/value-rules.integration.test.ts` and `value-merge.integration.test.ts` for each spec scenario

## 2. Frontend

- [x] 2.1 `packages/frontend/src/screens/value-rules-list.tsx`: on `name_taken` show the server message in the field (not "The change was not saved"); clear it on typing
- [x] 2.2 Same file: the duplicate-name line for active rules
- [x] 2.3 `packages/frontend/src/chat/panel.tsx`: on `name_taken` keep the card's name field open with the server message
- [x] 2.4 Tests next to the existing frontend tests of both screens

## 3. Check

- [x] 3.1 `pnpm check`, `pnpm -r typecheck`, the integration tests with a database, and the tester browser suites with `A11Y_BROWSER`
