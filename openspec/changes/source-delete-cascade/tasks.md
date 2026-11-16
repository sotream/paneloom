## 1. Backend

- [ ] 1.1 Migration `0010_audit_delete.sql`: the `kind` check allows `delete`; `GET /runs?kind=delete` and its error text
- [ ] 1.2 `DELETE /sources/{id}?dashboards=N`: transaction, `dashboards_changed`, `source_in_use` without the parameter, audit rows, dataset drop after commit
- [ ] 1.3 OpenAPI, integration tests (count matches, count differs, none, CSV dataset dropped, audit rows, editor refused)

## 2. Design system

- [ ] 2.1 `Button` `variant="danger"` and `MenuItem` `tone="danger"` with stories in both themes

## 3. Frontend

- [ ] 3.1 The source deletion dialog with the list, the count, focus on Cancel, the changed-list state
- [ ] 3.2 Existing destructive buttons use the danger variant

## 4. Docs and closing

- [ ] 4.1 `docs/api.md`, `docs/security.md`, `docs/ui.md`, `CHANGELOG.md`
- [ ] 4.2 `pnpm check`, `pnpm build`, a11y job pass
