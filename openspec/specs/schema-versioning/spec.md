# schema-versioning Specification

## Purpose
TBD - created by archiving change add-catalog-and-validator. Update Purpose after archive.

## Requirements

### Requirement: Version field

A dashboard description carries `version`, a positive integer. `DASHBOARD_VERSION` (exported) SHALL be `1`. `validateDashboard` accepts only `version` equal to `DASHBOARD_VERSION` (see `dashboard-validation` for the issue codes); it never migrates.

#### Scenario: Current version

- **WHEN** `DASHBOARD_VERSION` is read
- **THEN** it is `1`, and `EXAMPLE_DASHBOARD.version` equals it

### Requirement: Migration hook

`migrateDashboard(input: unknown, options?: { migrations?: readonly Migration[], target?: number }): MigrationResult` SHALL bring a stored dashboard to the target version (default `DASHBOARD_VERSION`) and SHALL NOT validate it. A `Migration` is `{ from: number, to: number, up(document): object }` with `to === from + 1`. `dashboardMigrations` (exported) is the list shipped with the package; in this change it SHALL be an empty array. The result is `{ ok: true, value, from, to, steps }` (`value` a new object with `version` equal to `to`; `from` the input version; `steps` the number of migrations applied) or `{ ok: false, error: { code, message, version? } }` with `code` one of:

- `not_an_object`: the input is not a plain object (`null`, array, primitive);
- `missing_version`: the input has no `version` key;
- `invalid_version`: `version` is not a positive integer (`0`, `-1`, `1.5`, `"1"`, `null`);
- `unsupported_version`: `version` is greater than the target (stored by a newer release); `version` is set to that value;
- `no_migration_path`: `version` is below the target and some step from `version` up to the target has no migration; `version` is set to the version for which none was found;
- `migration_failed`: a step threw, or returned something that is not a plain object; `version` is set to the step's `from`.

Each `up` SHALL receive a deep copy of the document, and the input SHALL NOT be modified. The migrator SHALL set `version` to the step's `to` after each step, whatever `up` returned. `migrateDashboard` SHALL NOT throw for any `input`. If `options.migrations` contains a migration with `to !== from + 1` or two migrations with the same `from`, it SHALL throw a `TypeError` (a programming error, not a data error).

#### Scenario: Already current

- **WHEN** `migrateDashboard(EXAMPLE_DASHBOARD)` is called
- **THEN** the result is `{ ok: true, value, from: 1, to: 1, steps: 0 }` with `value` deep-equal to `EXAMPLE_DASHBOARD`

#### Scenario: Newer than known

- **WHEN** `migrateDashboard({ version: 2, title: "t", widgets: [] })` is called with the default options
- **THEN** the result is `{ ok: false, error: { code: "unsupported_version", version: 2, message: <string> } }`

#### Scenario: Chain of two steps

- **GIVEN** `migrations` `[{ from: 1, to: 2, up: d => ({ ...d, subtitle: "" }) }, { from: 2, to: 3, up: d => ({ ...d, extra: true }) }]` and `target` `3`
- **WHEN** `migrateDashboard({ version: 1, title: "t", widgets: [] }, { migrations, target: 3 })` is called
- **THEN** the result is `{ ok: true, value: { version: 3, title: "t", widgets: [], subtitle: "", extra: true }, from: 1, to: 3, steps: 2 }`

#### Scenario: Version set by the migrator

- **GIVEN** a migration `{ from: 1, to: 2, up: d => ({ ...d, version: 99 }) }` and `target` `2`
- **WHEN** `migrateDashboard({ version: 1, title: "t", widgets: [] }, { migrations, target: 2 })` is called
- **THEN** `value.version` is `2`

#### Scenario: Input untouched, steps isolated

- **GIVEN** a migration whose `up` mutates its argument (`d.title = "changed"`) and returns it
- **WHEN** `migrateDashboard` is called with a deeply frozen input
- **THEN** it does not throw, `value.title` is `"changed"` and the input is unchanged

#### Scenario: Gap in the chain

- **GIVEN** `migrations` `[{ from: 2, to: 3, up: d => d }]` and `target` `3`
- **WHEN** `migrateDashboard({ version: 1, title: "t", widgets: [] }, { migrations, target: 3 })` is called
- **THEN** the result is `{ ok: false, error: { code: "no_migration_path", version: 1, message: <string> } }`

#### Scenario: Failing step

- **GIVEN** a migration `{ from: 1, to: 2, up: () => { throw new Error("boom") } }` and another with `up: () => 5`
- **WHEN** `migrateDashboard` is called with each (target `2`)
- **THEN** both results are `{ ok: false, error: { code: "migration_failed", version: 1, ... } }` and the message does not contain a stack trace

#### Scenario: Bad inputs

- **WHEN** `migrateDashboard` is called with `null`, `[]`, `"x"`, `{}`, `{ version: 0 }`, `{ version: -1 }`, `{ version: 1.5 }`, `{ version: "1" }`, `{ version: null }`
- **THEN** the error codes are, in order: `not_an_object`, `not_an_object`, `not_an_object`, `missing_version`, `invalid_version`, `invalid_version`, `invalid_version`, `invalid_version`, `invalid_version`

#### Scenario: Older than target but below the chain

- **WHEN** `migrateDashboard({ version: 1, ... }, { migrations: [], target: 2 })` is called
- **THEN** the error code is `no_migration_path`

#### Scenario: Programming errors throw

- **WHEN** `migrateDashboard(EXAMPLE_DASHBOARD, { migrations: [{ from: 1, to: 3, up: d => d }] })` is called, and again with two migrations that both have `from` `1`
- **THEN** each call throws a `TypeError`

#### Scenario: Shipped list

- **WHEN** `dashboardMigrations` is read
- **THEN** it is an empty array and is frozen

### Requirement: Frozen fixtures

`packages/catalog/fixtures/v1/` SHALL hold valid version 1 dashboards that stay valid for as long as version 1 is supported: at least `crm-overview.json` (`EXAMPLE_DASHBOARD`), `empty.json` (`{ "version": 1, "title": "Empty", "widgets": [] }`), and `all-components.json` (one widget of each of the five components, no overlap, the `Filter` on row 0 above all other widgets; it passes `validateDashboard` without a schema).

#### Scenario: Fixtures validate

- **WHEN** every `*.json` file in `packages/catalog/fixtures/v1/` is passed to `validateDashboard`
- **THEN** every result is `ok`, and `crm-overview.json` also passes with `{ schema: EXAMPLE_SCHEMA }`

#### Scenario: Components covered

- **WHEN** the `component` values in `all-components.json` are collected
- **THEN** they are exactly the five names of `componentNames`, each once

#### Scenario: Fixtures survive migration

- **WHEN** each fixture is passed to `migrateDashboard` with the default options
- **THEN** each result is `ok` with `steps` `0`

### Requirement: Change policy

`docs/catalog.md` SHALL state: a change that makes a previously valid description invalid, or changes what a valid one means, bumps `version`, adds a `Migration` from the previous version, adds a frozen fixture directory for the new version and keeps the old one while migrations from it exist; an additive change (a new optional prop, a new variant, a new component, a new issue code) does not bump the version.

#### Scenario: Policy is documented

- **WHEN** `docs/catalog.md` is read
- **THEN** it contains a section titled `Versioning` that mentions `version`, `migrateDashboard`, `fixtures` and says that new optional props, variants, components and issue codes do not bump the version
