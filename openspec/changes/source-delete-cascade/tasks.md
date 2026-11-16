## 1. Backend

- [x] 1.1 Migration `0010_audit_delete.sql`: the `kind` check allows `delete`; `GET /runs?kind=delete` and its error text
- [x] 1.2 `DELETE /sources/{id}?dashboards=N`: transaction, `dashboards_changed`, `source_in_use` without the parameter, audit rows, dataset drop after commit
- [x] 1.3 OpenAPI, integration tests (count matches, count differs, none, CSV dataset dropped, audit rows, editor refused)

## 2. Design system

- [x] 2.1 `Button` `variant="danger"` (m, s, all states; confirm button of a destructive dialog only), `MenuItem` `tone="danger"` and `MenuDivider`, with stories in both themes

## 3. Frontend

- [x] 3.1 The source deletion dialog with the list, the count, focus on Cancel, the changed-list state
- [x] 3.2 The source row's ⋯ menu (admin only) with Delete last, after a MenuDivider, trash-2 in the danger tone
- [x] 3.3 The confirm buttons of the existing destructive dialogs use the danger variant

## 4. Docs and closing

- [x] 4.1 `docs/api.md`, `docs/security.md`, `docs/ui.md`, `CHANGELOG.md`
- [x] 4.2 `pnpm check`, `pnpm build`, a11y job pass
