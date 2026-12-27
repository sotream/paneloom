## 1. Store

- [ ] 1.1 `packages/backend/migrations/<next>_value_rule_previous.sql`: `ALTER TABLE value_rules ADD COLUMN previous jsonb;` plus the upgrade fixture and test as `packages/backend/test/fixtures/upgrade/README.md` says
- [ ] 1.2 `packages/backend/src/api/value-rules.ts` and `findings.ts`: every other `UPDATE value_rules SET "values"` also sets `previous = NULL`

## 2. API

- [ ] 2.1 `value-rules.ts`: `GET .../merge-options` (read with `readValues`; count all dashboards of the source that read the column, reusing the function of `keep-finding-open` if it is merged)
- [ ] 2.2 `value-rules.ts`: `POST .../merge` (name check via `nameTaken`, lock the source row) and `POST .../unmerge`; `canUndo` in `ruleView`; select `previous`
- [ ] 2.3 Register the three routes in `packages/backend/src/auth/roles.ts` (editor), `api/grants.ts`, `api/openapi.ts`; document in `docs/api.md`
- [ ] 2.4 Integration tests in `packages/backend/test/value-rules.integration.test.ts` for each scenario

## 3. Chat

- [ ] 3.1 `findings.ts` `lookup`: expand a typed value held by a rule to all the rule's spellings; tests in `value-merge.integration.test.ts`

## 4. Frontend

- [ ] 4.1 `packages/frontend/src/api.ts`, `types.ts`: the three calls and `canUndo`
- [ ] 4.2 `screens/value-rules-list.tsx`: "Merge with…" (Dialog, value list, `FindingCard` from the design system), "Undo merge", the "merge them" link in the refusal
- [ ] 4.3 Frontend tests; keyboard and screen-reader names of the new actions

## 5. Check

- [ ] 5.1 `pnpm check`, `pnpm -r typecheck`, integration tests with a database, tester browser suites with `A11Y_BROWSER`
