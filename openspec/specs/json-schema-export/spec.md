# json-schema-export Specification

## Purpose
TBD - created by archiving change add-catalog-and-validator. Update Purpose after archive.

## Requirements

### Requirement: Generated files

`pnpm --filter @paneloom/catalog build:schemas` SHALL write two files, committed to the repository:

- `packages/catalog/schema/dashboard.v1.schema.json`: the JSON Schema (draft 2020-12, `$schema` `https://json-schema.org/draft/2020-12/schema`, `$id` `urn:paneloom:schema:dashboard:1`, `title` `Paneloom dashboard description, version 1`) of `Dashboard`, generated from `dashboardSchema`. Its `description` SHALL say that it carries the structural rules only and that layout, data-requirement, alias, filter-target and schema-aware rules need `validateDashboard`.
- `packages/catalog/schema/catalog.v1.json`: `{ "version": 1, "layout": <layoutRules>, "components": [...] }` where `components` lists, in `componentNames` order, `{ name, usage, variants, size, data, propsSchema }` and `propsSchema` is the JSON Schema of the entry's `props`.

Output SHALL be deterministic (UTF-8, 2-space indentation, a trailing newline, keys in a stable order) so that two runs give byte-identical files. `pnpm build` of the package SHALL run it. The files SHALL be reproducible from the sources: a test SHALL regenerate them in memory and compare with the committed files.

#### Scenario: Files exist and parse

- **WHEN** the two files are read
- **THEN** both parse as JSON; the first has `$schema`, `$id` and `title` as above; the second has `version` `1`, `layout.columns` `12`, and `components` with the five names in order

#### Scenario: Deterministic

- **WHEN** `build:schemas` is run twice
- **THEN** the files are byte-identical between runs and to the committed ones

#### Scenario: No drift

- **GIVEN** a change to the `title` maximum in the zod schema without regenerating
- **WHEN** the package tests run
- **THEN** the drift test fails and its message names `pnpm --filter @paneloom/catalog build:schemas`

#### Scenario: Catalog file matches the code

- **WHEN** `catalog.v1.json` is compared with `catalog`, `componentNames` and `layoutRules`
- **THEN** `usage`, `variants`, `size`, `data` of every component and the layout constants are equal

### Requirement: Structural agreement with the zod schemas

For every structural rule the JSON Schema and `dashboardSchema` SHALL give the same verdict. Rules that JSON Schema cannot express are not part of `dashboardSchema` either (they belong to the validator), so this holds for the whole corpus of the scenarios of `dashboard-description` and `component-catalog`.

#### Scenario: Valid documents

- **WHEN** each file of `packages/catalog/fixtures/v1/` is validated with a draft 2020-12 JSON Schema validator against `dashboard.v1.schema.json`
- **THEN** every one is valid

#### Scenario: Structural failures

- **WHEN** these documents are validated against the JSON Schema: `EXAMPLE_DASHBOARD` with an unknown key in `/widgets/0`; with `/widgets/0/component` set to `"Gauge"`; with `/widgets/0/props/format` set to `"euro"`; with `/widgets/0/props/title` removed; with a measure `{ "agg": "sum", "alias": "x" }`; with a filter `{ "field": "a", "op": "between", "value": [1, 2, 3] }`; with `/title` set to `"A\nB"`; with `/widgets/0/layout/col` set to `12`; with `/widgets/0/confidence` set to `2`; with 25 widgets
- **THEN** every one is invalid

#### Scenario: Same verdict as zod

- **WHEN** the documents of the two previous scenarios are checked by both the JSON Schema and `dashboardSchema.safeParse`
- **THEN** for each document the two verdicts are equal

#### Scenario: Semantic rules are out of the JSON Schema

- **WHEN** `EXAMPLE_DASHBOARD` with `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }` (overlap) is validated against the JSON Schema
- **THEN** it is valid, while `validateDashboard` reports `layout_overlap`

### Requirement: Self-contained schema

The JSON Schema SHALL use only keywords of draft 2020-12 and the `format` values it defines (none is required), SHALL NOT reference any external URL, and SHALL be accepted by a strict draft 2020-12 validator without custom keywords.

#### Scenario: Compiles strictly

- **WHEN** `dashboard.v1.schema.json` is compiled by an Ajv 2020-12 instance with `strict` mode on
- **THEN** compilation succeeds without warnings

#### Scenario: No external references

- **WHEN** every `$ref` and `$id` in the file is listed
- **THEN** each `$ref` starts with `#` and the only `$id` is `urn:paneloom:schema:dashboard:1`

### Requirement: Documentation

`docs/catalog.md` SHALL document every component (name, props, variants, size limits, data requirements), every code in `issueCodes` with its meaning and path rule, the layout constants, the two generated files and how to regenerate them, and the draft status of sizes, variants, props and pairings pending the designer.

#### Scenario: Codes documented

- **WHEN** `docs/catalog.md` is read
- **THEN** every value in `issueCodes` and every name in `componentNames` appears in it

#### Scenario: Regeneration documented

- **WHEN** `docs/catalog.md` is read
- **THEN** it contains the command `pnpm --filter @paneloom/catalog build:schemas`
### Requirement: The generated schemas carry the join keys

The generated JSON Schema files of the dashboard description (`json-schema-export`) SHALL be regenerated so that a query has the optional `joins` (an array of at most 4 objects with `table`, `as`, `via`, no other property, `additionalProperties: false`) and so that a measure with a `field`, a dimension and every condition have the optional `table`. The files SHALL still agree with the zod schemas on every case of "Structural agreement with the zod schemas", with the new cases added: a valid join, a join with `on`, and five joins (a `table` on a `count` of rows is a semantic refusal, not a structural one, so it is not a case here). The committed files SHALL equal the generated ones (the existing "No drift" scenario, `pnpm --filter @paneloom/catalog build:schemas`).

#### Scenario: Agreement

- **WHEN** the new cases are validated by the zod schema and by the JSON Schema
- **THEN** the answers agree on every one

#### Scenario: A document without the keys

- **WHEN** `EXAMPLE_DASHBOARD` is validated by the regenerated JSON Schema
- **THEN** it is valid

#### Scenario: Drift

- **WHEN** the generator runs and the output is compared with the committed files
- **THEN** they are equal
