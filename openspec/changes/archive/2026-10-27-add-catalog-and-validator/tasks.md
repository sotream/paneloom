## 1. Setup

- [ ] 1.1 Add `zod` (exact, runtime) and `ajv` (exact, dev) to `@paneloom/catalog`, update the lockfile; keep `dependencies` to `zod` only
- [ ] 1.2 Fixtures: `fixtures/v1/crm-overview.json`, `fixtures/v1/empty.json`, `fixtures/v1/all-components.json`, `fixtures/source-schema.crm.json`, exactly as in the specs

## 2. Schemas and catalog

- [ ] 2.1 `src/schema.ts`: text-safety pattern, `querySpecSchema`, `widgetSchema` (discriminated on `component`), `dashboardSchema`; strict objects; no refinements, no defaults (spec `dashboard-description`)
- [ ] 2.2 `src/catalog.ts`: the five entries, `componentNames`, deep freeze (spec `component-catalog`)
- [ ] 2.3 `src/layout-rules.ts`: `layoutRules` read from `tokens/tokens.json` values, pairings list, deep freeze (spec `layout-rules`)
- [ ] 2.4 Tests: every scenario of `dashboard-description` and `component-catalog`

## 3. Validator

- [ ] 3.1 `src/issues.ts`: `ValidationIssue`, `issueCodes`, JSON Pointer escaping, zod-issue to our code mapping, `received` cutting, `allowed` capping
- [ ] 3.2 `src/validate.ts`: stages (document, structure per widget, semantic per widget, dashboard-wide), data requirements, aliases, targets, layout bounds, sizes, overlap, pairing, schema-aware checks with `SourceSchema`, ordering, dedup, 50-issue cap, bounded work, no-throw wrapper (specs `layout-rules`, `dashboard-validation`)
- [ ] 3.3 `validateWidget` with `others`
- [ ] 3.4 Tests: every scenario of `layout-rules` and `dashboard-validation`, including the robustness inputs

## 4. Versioning

- [ ] 4.1 `src/migrate.ts`: `DASHBOARD_VERSION`, `dashboardMigrations` (empty), `migrateDashboard` (spec `schema-versioning`)
- [ ] 4.2 Tests: every scenario of `schema-versioning`, including the frozen-fixture test

## 5. Generated files and docs

- [ ] 5.1 `src/schema-cli.ts` and script `build:schemas`; wire it into the package `build`; commit `schema/dashboard.v1.schema.json` and `schema/catalog.v1.json`
- [ ] 5.2 Tests: drift, determinism, structural agreement with zod, strict Ajv compile (spec `json-schema-export`)
- [ ] 5.3 `docs/catalog.md` (components, codes, constants, generated files, Versioning section, draft status)
- [ ] 5.4 Test that every code and component name appears in `docs/catalog.md`

## 6. Exports and close-out

- [ ] 6.1 `src/index.ts` exports exactly the names of `design.md` decision 3, plus `tokensToCss` and `TokenError`; test for the package boundary (no `node:` imports outside the two CLI files)
- [ ] 6.2 Run `pnpm check` and `pnpm build`; report anything not run
