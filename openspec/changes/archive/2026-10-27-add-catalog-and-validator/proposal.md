## Why

The component catalog is the contract between designer, renderer and model (spec principle 1): nothing renders that is not in it, and a bad model answer never reaches the screen (principle 4). Task group 2 builds that contract as code: the public schemas of the dashboard description, the five catalog entries, the layout rules, and a validator that turns any untrusted input into either a clean dashboard or a precise, repair-friendly list of problems. It also fixes the versioning rule that spec section 11 requires for stored dashboards, before any dashboard is stored.

Everything is a pure library in `packages/catalog`. It is checkable from the outside through its public exports, so the hidden acceptance suite can be written from the scenarios.

## What Changes

- zod schemas for `Dashboard`, `Widget` and `QuerySpec` (spec section 4), strict: unknown keys are errors, strings cannot carry control or invisible characters.
- A catalog of five entries (`KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`): typed props, variants, minimum and maximum grid size, data requirements, a plain-language usage note.
- Layout rules as data: 12 columns, row unit 72 px, gutter 16, widget padding 20 (equal to the committed tokens), bounds, per-component sizes, no overlap, one draft pairing rule.
- `validateDashboard` and `validateWidget`: structural checks, layout checks, data-requirement checks and, when a source schema is supplied, column existence and type fit. Result is `{ ok: true, value }` or `{ ok: false, errors, truncated }` with a stable issue shape and stable codes.
- `migrateDashboard` and the versioning rule: an integer `version`, a migration chain, frozen fixtures.
- Generated JSON Schema files and a catalog description file, committed, with a drift check.
- `docs/catalog.md`: the reference for components, issue codes and the versioning policy.

## Capabilities

### New Capabilities

- `dashboard-description`: the `Dashboard`, `Widget` and `QuerySpec` shapes and their structural rules; the reference example used by the other specs.
- `component-catalog`: the five entries and the public exports of the package.
- `layout-rules`: grid constants, bounds, sizes, overlap, pairing.
- `dashboard-validation`: the validator API, result and issue shapes, issue codes, ordering, schema-aware and data-requirement checks, robustness.
- `schema-versioning`: `version`, `migrateDashboard`, frozen fixtures, change policy.
- `json-schema-export`: the generated JSON Schema and catalog files.

### Modified Capabilities

None. The group 1 specs are not changed; `packages/catalog` gains source and one runtime dependency (`zod`).

## Impact

- `packages/catalog`: new modules under `src/`, `schema/` (generated, committed), `fixtures/`, tests. The existing tokens code and `build:tokens` are unchanged.
- New script `build:schemas`; `pnpm build` runs it, `pnpm check` runs the new unit tests. No Docker, no PostgreSQL.
- `docs/catalog.md` (new). `docs/configuration.md` and the image are untouched: no new environment variable, nothing at runtime in the backend yet.
- New exact-pinned dependencies: `zod` (runtime, in `@paneloom/catalog`), `ajv` (dev, tests only).

## Out of scope

- Everything from groups 3 to 7. In particular: the `DataSourceAdapter` interface and its `Schema` type, compiling `QuerySpec` to SQL, execution, read-only enforcement, the injection suite of the compiler (group 3); prompts and the repair loop (group 4); any React or design-system code (group 5); how a `Filter` narrows other widgets at render time, responsive layouts, the states of section 7 (group 6).
- Storing dashboards and running migrations against a database (the hook is specified, the store is not).
- An auto-layout helper that places widgets for the model.
- Changes to the group 1 backend, image, deploy files or CI.

## Honest limits

- Sizes, variants, props and the pairing rule are draft values chosen by the author of this change; the designer owns them (spec section 4) and confirms in group 5. They are data in one place, so changing them is a small edit, but a change after dashboards are stored follows the versioning policy.
- The builder, the reviewer and the author of the hidden suite are one model family and can share a misreading of this change. The owner's reading of this change is the real control.
