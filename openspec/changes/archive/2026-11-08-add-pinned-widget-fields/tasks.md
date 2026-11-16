## 1. Catalog

- [x] 1.1 Optional `pinned` in the widget schema with the closed path set and the per-component prop check; regenerate the JSON schemas; fixtures and tests (valid, duplicates, too many, unknown path, a prop the component does not have, old dashboards still valid at version 1)

## 2. Model

- [x] 2.1 `pinnedPaths` helpers (read, restore, strip) with tests
- [x] 2.2 `editWidget` restores pinned fields before validation, keeps the old `pinned`, returns `restored`; tests (kept, changed and restored, absent pin, invalid after restore goes to repair, repair fails leaves the widget unchanged)
- [x] 2.3 `generateDashboard` strips `pinned` from the model's widgets; test

## 3. Backend and docs

- [x] 3.1 The edit route returns `restored`; the dashboard `PUT` accepts and validates `pinned`; OpenAPI and `docs/api.md`; tests (a PUT with a pin, an edit that tries to change a pin, a revert that brings the pin back)
- [x] 3.2 `docs/catalog.md`, `docs/model.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass
