## 1. Data

- [ ] 1.1 `idLikeColumns(table, hidden)` (the rule of decision 3, hidden columns, dimension skip, at most 3) in `@paneloom/data`, exported with `PERSONAL` and the default redaction check it uses; unit tests

## 2. Backend

- [ ] 2.1 `run-extras.ts`: the distinct counts in the existing aggregate, `repeats`; the non-positive second aggregate and `nonPositive` (decisions 6 to 9); the cap of two extras; the run route passes the settings' hidden columns; `openapi.ts`, `docs/api.md`
- [ ] 2.2 Tests: unit (the spec's list), and integration on a helpdesk-shaped table (400 rows, 380 distinct, zeros and negatives) and on the clean crm leads; `test:integration` of the backend and the data package

## 3. Frontend

- [ ] 3.1 `types.ts`, `messages.ts`, `data-notes.ts`: the two notes, the order and the cap of two, the KPI one line; tests; `docs/ui.md`
- [ ] 3.2 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; the work may be split into reviewable pull requests (data and backend, frontend)
