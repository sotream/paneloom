## 1. Catalog

- [x] 1.1 `BarChart` rules and props (one measure, one dimension without a bucket, `limit` at most 50, `categoryOrder`, `summable`, `top`); tests
- [x] 1.2 `DataTable` props (`columns` objects, `sort`, `threshold`, rules for `polarity` and `previous`); tests
- [x] 1.3 `DASHBOARD_VERSION` 2 and the migration 1 to 2 with its tests (each rule of the design, a stored v1 fixture of each shape still reads)
- [x] 1.4 `usage` of both components; regenerate the JSON schemas; fixtures

## 2. Model and evals

- [x] 2.1 The scripted provider and the cases that use a bar chart or a table follow the new shape; the cases' checks pass
- [ ] 2.2 Measured eval before and after with the owner's key (at least 5 repeats, `GENERATE_ATTEMPTS=1`); the report is in the pull request; no case drops. NOT DONE: it needs the owner's key. Prompt ids are `generate@2`, `repair@2`, `edit@2` and `edit-repair@2`; the pull request must not be merged before the owner runs the before (main) and after reports and no case drops

## 3. Backend and docs

- [x] 3.1 A stored version is migrated when read; a save writes version 2; integration test with a version 1 row
- [x] 3.2 `docs/catalog.md`, `docs/model.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass
