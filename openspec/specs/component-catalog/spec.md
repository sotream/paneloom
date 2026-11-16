# component-catalog Specification

## Purpose
TBD - created by archiving change add-catalog-and-validator. Update Purpose after archive.

## Requirements

### Requirement: Catalog entries

`@paneloom/catalog` SHALL export `componentNames` equal to `["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"]` and `catalog`, a deeply frozen object with one entry per name. An entry (`CatalogEntry`) SHALL have: `name`; `usage` (a single-paragraph plain-language note, 20 to 400 characters, no line breaks, meant to be given to a model); `variants` (a non-empty array of strings, the first is the renderer default); `size` (`{ min: { w, h }, max: { w, h } }`); `data` (`{ measures: { min, max }, dimensions: { min, max, kind }, maxTotal }` where `kind` is `"any"`, `"time"` or `"plain"`); `props` (a strict zod object schema). The values SHALL be:

| name | variants | size min | size max | measures | dimensions (kind) | maxTotal |
| --- | --- | --- | --- | --- | --- | --- |
| `KpiCard` | `default`, `compact` | 2 x 2 | 4 x 3 | 1 to 1 | 0 to 1 (`time`) | 2 |
| `LineChart` | `default`, `area` | 4 x 3 | 12 x 8 | 1 to 4 | 1 to 1 (`time`) | 5 |
| `BarChart` | `default`, `horizontal`, `stacked` | 4 x 3 | 12 x 8 | 1 to 4 | 1 to 1 (`any`) | 5 |
| `DataTable` | `default`, `compact` | 4 x 3 | 12 x 12 | 0 to 12 | 0 to 12 (`any`) | 12 |
| `Filter` | `default` | 2 x 1 | 6 x 2 | 0 to 0 | 1 to 1 (`plain`) | 1 |

`kind` means: `any`, a dimension may or may not have a `bucket`; `time`, every dimension must have a `bucket`; `plain`, no dimension may have a `bucket`.

#### Scenario: Names

- **WHEN** `componentNames` and `Object.keys(catalog)` are read
- **THEN** both equal `["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"]`

#### Scenario: Table of values

- **WHEN** each `catalog[name]` is read
- **THEN** `variants`, `size`, `data` equal the table above, `entry.name` equals the key, and `usage` has 20 to 400 characters without `\n`

#### Scenario: Frozen

- **WHEN** `Object.isFrozen` is applied to `catalog`, to each entry, to `variants`, `size`, `size.min`, `size.max` and `data` of each entry
- **THEN** it is `true` for all

#### Scenario: Mutation has no effect

- **WHEN** code tries `catalog.KpiCard.size.min.w = 9` in strict mode
- **THEN** it throws a `TypeError` and `catalog.KpiCard.size.min.w` is still `2`

### Requirement: Component props

Each `props` schema SHALL be strict and accept exactly these keys, with these rules. `variant`, where listed, is one of the entry's `variants`. `title`, `label` and similar text keys follow the text-safety rule. Optional keys SHALL be accepted when absent.

- `KpiCard`: `title` (required, 1 to 80 characters), `format` (`number`, `percent`, `currency`), `unit` (1 to 16 characters), `decimals` (integer 0 to 6), `variant`.
- `LineChart`: `title` (1 to 80 characters), `yFormat` (`number`, `percent`, `currency`), `showLegend` (boolean), `variant`.
- `BarChart`: `title` (1 to 80 characters), `yFormat` (`number`, `percent`, `currency`), `showLegend` (boolean), `variant`.
- `DataTable`: `title` (1 to 80 characters), `columns` (array of 1 to 12 strings matching the alias pattern), `pageSize` (integer 5 to 100), `variant`.
- `Filter`: `label` (required, 1 to 80 characters), `control` (required: `select`, `multiselect`, `date_range`), `targets` (array of 1 to 23 strings matching the widget id pattern), `variant`.

#### Scenario: Minimal props

- **WHEN** `props` is `{ "title": "Leads" }` for `KpiCard`, `{}` for `LineChart`, `{}` for `BarChart`, `{}` for `DataTable`, `{ "label": "Stage", "control": "select" }` for `Filter`
- **THEN** each validates

#### Scenario: Required props

- **WHEN** `props` is `{}` for `KpiCard`, and `{ "label": "Stage" }` for `Filter`
- **THEN** both fail

#### Scenario: Unknown prop and wrong values

- **WHEN** a `KpiCard` has `props` `{ "title": "x", "colour": "red" }`, `{ "title": "x", "format": "euro" }`, `{ "title": "x", "decimals": 7 }`, `{ "title": "x", "variant": "area" }`, or `{ "title": "" }`
- **THEN** each fails

#### Scenario: Variant per component

- **WHEN** `variant` is `area` on `LineChart`, `horizontal` on `BarChart`, `compact` on `DataTable`
- **THEN** each validates; `stacked` on `LineChart` and `compact` on `Filter` fail

#### Scenario: Table pagination bounds

- **WHEN** a `DataTable` `pageSize` is `5` or `100`
- **THEN** it validates; `4`, `101` and `10.5` fail

### Requirement: Public exports and package boundary

`@paneloom/catalog` SHALL export the names listed in `design.md` decision 3, and still `tokensToCss` and `TokenError`. Its only runtime dependency SHALL be `zod` (exact version). Modules reachable from `src/index.ts` SHALL NOT import any `node:` module.

#### Scenario: Exports exist

- **WHEN** the package entry point is imported
- **THEN** `DASHBOARD_VERSION`, `layoutRules`, `catalog`, `componentNames`, `issueCodes`, `dashboardMigrations`, `dashboardSchema`, `widgetSchema`, `querySpecSchema`, `validateDashboard`, `validateWidget`, `migrateDashboard`, `tokensToCss`, `TokenError` are all defined, and `DASHBOARD_VERSION` is `1`

#### Scenario: Runtime dependencies

- **WHEN** `packages/catalog/package.json` is read
- **THEN** `dependencies` has exactly one key, `zod`, with an exact version (no range)

#### Scenario: No Node built-ins in the library

- **WHEN** the source files of `packages/catalog/src` other than `tokens-cli.ts` and `schema-cli.ts` are searched for imports of `node:` modules or `fs`, `path`, `child_process`
- **THEN** none is found

#### Scenario: Pure

- **WHEN** `validateDashboard(EXAMPLE_DASHBOARD)` is called twice
- **THEN** the two results deep-equal each other and `EXAMPLE_DASHBOARD` is unchanged
