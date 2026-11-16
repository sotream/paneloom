# monorepo-skeleton Specification

## Purpose
TBD - created by archiving change add-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: Workspace layout

The repository root SHALL be a pnpm workspace: `pnpm-workspace.yaml` lists `packages/*`, the root `package.json` is `private`, has `packageManager` set to an exact `pnpm@<major>.<minor>.<patch>` (optionally with a hash suffix), `engines.node` equal to `>=24`, and `.nvmrc` contains `24`. `pnpm-lock.yaml` SHALL be committed. Exactly these directories SHALL exist under `packages/`: `catalog`, `design-system`, `backend`, `frontend`, `evals`. Each SHALL have a `package.json` with `name` `@paneloom/<directory>`, `"private": true` and `"type": "module"`.

#### Scenario: Packages

- **WHEN** `pnpm -r list --depth -1 --json` is run in a fresh clone after install
- **THEN** the workspace packages are exactly `@paneloom/catalog`, `@paneloom/design-system`, `@paneloom/backend`, `@paneloom/frontend`, `@paneloom/evals` (plus the root)

#### Scenario: Reproducible install

- **WHEN** `pnpm install --frozen-lockfile` is run in a fresh clone
- **THEN** it exits `0`

#### Scenario: Lockfile drift is rejected

- **GIVEN** a dependency is added to `packages/backend/package.json` without updating the lockfile
- **WHEN** `pnpm install --frozen-lockfile` is run
- **THEN** it exits non-zero

### Requirement: Exact dependency versions

Every version in `dependencies`, `devDependencies` and `optionalDependencies` of every `package.json` SHALL be exact (matching `^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$`), except workspace links, which SHALL be `workspace:*`.

#### Scenario: No ranges

- **WHEN** every `package.json` in the repository (excluding `node_modules`) is scanned
- **THEN** no dependency version starts with `^`, `~`, `>`, `<`, `*` or equals `latest`, other than `workspace:*`

### Requirement: Dependency direction

`@paneloom/design-system` SHALL depend on `@paneloom/catalog`; `@paneloom/frontend` on `@paneloom/design-system`; `@paneloom/evals` on `@paneloom/catalog`. `@paneloom/backend` and `@paneloom/catalog` SHALL depend on no workspace package. There SHALL be no cycle.

#### Scenario: Declared edges

- **WHEN** the `workspace:*` dependencies of the five packages are listed
- **THEN** they are exactly `design-system -> catalog`, `frontend -> design-system`, `evals -> catalog`

### Requirement: Scripts

The root `package.json` SHALL define `lint`, `typecheck`, `test`, `test:integration`, `build` and `check`. Each package SHALL define `lint`, `typecheck`, `test` and `build`. `pnpm check` SHALL run lint, typecheck and unit tests, and SHALL need neither Docker nor PostgreSQL. `pnpm test:integration` SHALL need `TEST_DATABASE_URL`; when it is unset it SHALL exit non-zero with a message that contains `TEST_DATABASE_URL`.

#### Scenario: Clean checkout passes

- **WHEN** `pnpm check` and then `pnpm build` are run on a clean checkout of `main` after install, with no Docker daemon and no PostgreSQL reachable
- **THEN** both exit `0`

#### Scenario: Type errors fail the check

- **GIVEN** `const n: number = "x"` is added to `packages/backend/src/index.ts`
- **WHEN** `pnpm typecheck` is run
- **THEN** it exits non-zero

#### Scenario: Lint errors fail the check

- **GIVEN** an unused variable is added to `packages/backend/src/index.ts`
- **WHEN** `pnpm lint` is run
- **THEN** it exits non-zero

#### Scenario: Integration tests name their requirement

- **GIVEN** `TEST_DATABASE_URL` is unset
- **WHEN** `pnpm test:integration` is run
- **THEN** it exits non-zero and its output contains `TEST_DATABASE_URL`

### Requirement: Strict TypeScript

`tsconfig.base.json` at the root SHALL enable `strict` and `noUncheckedIndexedAccess`, and every package `tsconfig.json` SHALL extend it.

#### Scenario: Base config

- **WHEN** `tsconfig.base.json` is parsed
- **THEN** `compilerOptions.strict` and `compilerOptions.noUncheckedIndexedAccess` are `true`, and each `packages/*/tsconfig.json` has `extends` pointing at it

### Requirement: Tokens generator

`@paneloom/catalog` SHALL provide `pnpm --filter @paneloom/catalog build:tokens`, which reads `packages/catalog/tokens/tokens.json` (W3C design-tokens shape: nested groups, leaf objects with `$value` and `$type`, aliases written `{group.name}`) and writes `packages/catalog/dist/tokens.css` containing one `:root { ... }` block. A token's custom property name SHALL be `--` followed by its path segments joined with `-`. An alias SHALL become `var(--<path joined with ->)`. Output order SHALL follow file order and output SHALL be byte-identical on repeated runs. Path segments SHALL match `^[a-z0-9]+(-[a-z0-9]+)*$`. The committed `tokens.json` SHALL contain at least the tokens `layout.columns` (`12`), `layout.row-unit` (`72px`), `layout.gutter` (`16px`) and `layout.widget-padding` (`20px`).

#### Scenario: Names and values

- **WHEN** the generator runs on the committed `tokens.json`
- **THEN** `dist/tokens.css` contains `--layout-columns: 12;`, `--layout-row-unit: 72px;`, `--layout-gutter: 16px;` and `--layout-widget-padding: 20px;` inside one `:root` block

#### Scenario: Alias

- **GIVEN** a token `color.surface.canvas` with `$value` `{color.neutral.0}` and a token `color.neutral.0` with `$value` `#ffffff`
- **WHEN** the generator runs
- **THEN** the output contains `--color-surface-canvas: var(--color-neutral-0);` and `--color-neutral-0: #ffffff;`

#### Scenario: Deterministic

- **WHEN** the generator is run twice
- **THEN** the two `tokens.css` files are byte-identical

#### Scenario: Invalid token is rejected

- **GIVEN** a leaf without `$value`, or an alias to a token that does not exist, or a group named `Color/Surface`
- **WHEN** the generator runs
- **THEN** it exits non-zero, prints the offending token path on stderr, and writes no `dist/tokens.css`

### Requirement: Frontend placeholder

`@paneloom/frontend` SHALL be a Vite and React application whose `pnpm build` writes `dist/index.html` and bundled assets, and whose page contains the text `Paneloom`. The built `dist/` SHALL NOT reference any external host: no `http://` or `https://` URL in `src`, `href` or `url()` of the built HTML and CSS, and no web font or script from a CDN.

#### Scenario: Build output

- **WHEN** `pnpm --filter @paneloom/frontend build` is run
- **THEN** it exits `0`, `packages/frontend/dist/index.html` exists and contains `Paneloom` or references a bundled script whose content does

#### Scenario: Self-contained

- **WHEN** the built `dist/*.html` and `dist/**/*.css` are scanned for `src=`, `href=`, `@import` and `url(` targets
- **THEN** none starts with `http://`, `https://` or `//`

### Requirement: No telemetry

No package SHALL depend on an analytics, tracking or error-reporting SDK that sends data to a third party, and the backend SHALL make no outbound network connection other than to the host of `DATABASE_URL`.

#### Scenario: Isolated network

- **GIVEN** the production image runs on a Docker network created with `--internal` together with a PostgreSQL container
- **WHEN** it is started with a valid `DATABASE_URL` and `AUTO_MIGRATE=true`
- **THEN** `GET /readyz` returns `200` and the image's log shows no connection or DNS error for any other host
