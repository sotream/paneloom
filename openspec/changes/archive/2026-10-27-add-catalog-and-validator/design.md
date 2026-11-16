## Context

`docs/spec.md` sections 2, 4 and 11 define the catalog as a public, versioned contract with JSON Schema generated from zod, a validator that checks model output before anything reaches the canvas, layout rules owned by the designer, and a migration for stored dashboards when a breaking change ships. Group 1 delivered the monorepo and `packages/catalog` with the tokens generator. Group 2 fills `packages/catalog` with the contract. It is a pure TypeScript library, usable in the browser, the backend and the evals package.

## Goals / Non-Goals

**Goals:** one source of truth (zod) for structure; a validator whose output a model can repair from (stable codes, JSON Pointer paths, allowed values); layout rules that are data, not code; a versioning rule and a migration hook before anything is stored; JSON Schema and catalog description files that cannot drift from the code.

**Non-Goals:** everything in `proposal.md` under "Out of scope".

## Decisions

1. **Library shape.** Pure functions and plain data. No I/O, no clock, no randomness, no global state, no `node:` imports in modules reachable from `src/index.ts` (the generators `tokens-cli.ts` and `schema-cli.ts` are the only ones that touch the file system). Deterministic: same input, same output.
2. **zod 4**, exact pin; JSON Schema through `z.toJSONSchema` (draft 2020-12). Every structural rule is expressed with constructs that JSON Schema can carry (types, enums, `pattern`, min/max, `additionalProperties: false`, discriminated unions, tuples). Rules that JSON Schema cannot carry (unique items, cross-field and cross-widget rules) are semantic rules of the validator, never zod refinements, so that the JSON Schema and the zod schema agree on every structural verdict.
3. **Public API** (names are binding, they are the black-box surface), all exported from `@paneloom/catalog` (`src/index.ts`) next to the existing `tokensToCss` and `TokenError`:
   - constants: `DASHBOARD_VERSION` (`1`), `layoutRules`, `catalog`, `componentNames`, `issueCodes`, `dashboardMigrations` (`[]`);
   - zod schemas: `dashboardSchema`, `widgetSchema`, `querySpecSchema`;
   - functions: `validateDashboard(input, options?)`, `validateWidget(input, options?)`, `migrateDashboard(input, options?)`;
   - types: `Dashboard`, `Widget`, `QuerySpec`, `ComponentName`, `SourceSchema`, `ValidationIssue`, `IssueCode`, `ValidationResult`, `WidgetValidationResult`, `Migration`, `MigrationResult`, `CatalogEntry`.
4. **Dashboard description.** `{ version, title, widgets }`; `Widget = { id, component, props, query, layout, confidence }`; `QuerySpec = { source, table, measures, dimensions, filters, orderBy, limit }`. The sketch in spec section 4 has no `table`; it is added (single table per widget, no joins in version 1). All arrays are required, even when empty, and `limit` is required: no defaults are applied anywhere, so what the model emitted is what gets validated and what gets stored. The optional props of a component mean "renderer default".
5. **Component names** are exactly those of spec section 4: `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`. Props, variants, sizes and data requirements are in the `component-catalog` spec.
6. **Layout.** 12 columns, 0-based `col`/`row`, integers. The constants come from `packages/catalog/tokens/tokens.json` (a test compares them), so the designer's token export stays the single source for the grid. Responsive layouts are not part of version 1 of the description.
7. **Source schema as data.** The validator is given an optional `SourceSchema`: `{ sources: { [sourceId]: { tables: { name, columns: { name, type }[] }[] } } }` with logical column types `number`, `text`, `boolean`, `date`, `timestamp`, `other`. It is plain data defined here; group 3's adapter `introspect` result must map to it (or extend it compatibly). Without it, only structural, layout and data-requirement rules run.
8. **Validation stages per widget.** (a) structure (zod), (b) semantic rules (data requirements, aliases, filter targets, schema fit, layout bounds and sizes). A widget with structural errors gets no semantic errors; other widgets are still checked. Dashboard-wide rules (duplicate ids, overlap, pairing) involve only widgets that are structurally valid. A document that is not an object, has a wrong `version`, or has more than 24 widgets is reported at that level and its widgets are not examined (bounded work).
9. **Issue shape and codes are a public contract.** `{ code, path, message, widgetIndex?, widgetId?, expected?, received?, allowed? }`; `path` is an RFC 6901 JSON Pointer (root is the empty string; `~` and `/` in keys escaped as `~0` and `~1`). Codes are listed in `issueCodes` and in `docs/catalog.md`. New codes may be added later without a version bump; consumers must treat an unknown code as a generic failure. `message` is a single English sentence for humans and for the model; tests assert code and path, not the text.
10. **Ordering and limits.** Issues are sorted by `widgetIndex` (document-level issues first), then `path`, then `code`; at most one issue per (`path`, `code`); at most 50 issues are returned and `truncated` says whether more existed.
11. **Text safety.** Every string in the description matches one pattern that rejects C0 controls, DEL, line and paragraph separators, zero-width characters, byte-order mark and bidirectional controls. It is a `pattern`, so the JSON Schema carries it. Titles, labels and filter values are plain text; nothing is ever interpreted as markup or SQL here. A `field` string that is structurally fine but names no real column is caught only when a `SourceSchema` is given (`unknown_column`); turning fields into safe SQL identifiers is group 3's job.
12. **Versioning.** `version` is a positive integer, currently `1`. A change that makes a previously valid document invalid, or changes the meaning of a valid one, bumps it and ships a migration in `dashboardMigrations`; an additive change (a new optional prop, a new variant, a new component) does not. `migrateDashboard` applies a chain of `{ from, to: from + 1, up }` steps. Frozen fixtures under `packages/catalog/fixtures/v1/` must stay valid for as long as version 1 is supported. Until the first dashboard is stored (group 6), the owner may still edit draft values without a bump; after that, this rule applies.
13. **Generated files**, committed and drift-checked by a test: `packages/catalog/schema/dashboard.v1.schema.json` (JSON Schema of `Dashboard`, `$id` `urn:paneloom:schema:dashboard:1`) and `packages/catalog/schema/catalog.v1.json` (the catalog and layout rules as data, for docs, the model prompt in group 4 and embedding). `$id` is a URN because no domain is registered yet.
14. **Tests.** Vitest in `packages/catalog/test/`; `ajv` (2020-12 build) as a dev dependency for the JSON Schema checks. Everything runs inside `pnpm check`.
15. **Documentation.** `docs/catalog.md`: components, props, issue codes (a test checks every code in `issueCodes` appears), versioning policy, how to add a component.

## Risks / Trade-offs

- Required arrays and a required `limit` make the model's job slightly harder; in exchange validation is exact and nothing is defaulted silently. Revisit with eval data (group 4).
- One draft pairing rule and draft sizes can be wrong for the designer. They are data in one file, and `docs/catalog.md` says they are draft.
- Splitting structure (zod, also in JSON Schema) from semantics (validator only) means a third party using only the JSON Schema gets a weaker check. The generated file states this in its `description`, and `docs/catalog.md` says to use `validateDashboard` for the full check.
- Capping issues at 50 can hide later problems from a repair prompt; the repair loop in group 4 runs once and validates again.

## Open questions

Each item is answered with a default; it changes on the owner's word.

1. `QuerySpec.table` is added to the sketch. Answer: yes, one table per widget, no joins in version 1.
2. Who owns the source schema type? Answer: `SourceSchema` is defined here as plain data; group 3 maps adapter `introspect` output to it or extends it compatibly.
3. How does a `Filter` narrow other widgets? Answer: not decided here. Group 2 checks only structure: `targets` exist, are not Filters, are not the Filter itself; the filter's own `query` names the column and table it lists values of. Group 6 defines the application.
4. Pairing rules. Answer: one draft rule (a Filter sits on a row not below any widget it targets), kept as data for the designer to replace or extend.
5. Sizes, variants, props. Answer: draft values in the `component-catalog` spec; the designer confirms in group 5.
6. Responsive layouts (tablet, phone). Answer: out of scope; version 1 describes the 12-column desktop grid, the renderer reflows.
7. Grid indexing. Answer: 0-based `col` and `row`; at most 200 rows; at most 24 widgets per dashboard.
8. `confidence`. Answer: a number from 0 to 1 inclusive, required; the "low confidence" threshold belongs to the renderer.
9. Why `zod 4`? Answer: built-in JSON Schema output; no extra generator package.
10. Defaults and optional arrays. Answer: none; every array and `limit` is required.
11. Raw SQL. Answer: no string anywhere in the description is SQL; the description cannot express a write (spec section 6).
12. Unknown issue codes and message wording. Answer: codes are additive; wording is not a contract.
13. Auto-layout helper for weak models. Answer: deferred to group 4 if evals show the need.
14. Where do the designer's tokens enter? Answer: only the four layout constants, through `tokens.json`; colour and type tokens stay in the tokens generator for group 5.
