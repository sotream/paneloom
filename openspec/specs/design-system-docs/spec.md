# design-system-docs Specification

## Purpose
TBD - created by archiving change add-storybook. Update Purpose after archive.

## Requirements

### Requirement: Offline Storybook with telemetry off

The repository SHALL provide `pnpm storybook` (dev server) and `pnpm build-storybook` (static site) from the package `@paneloom/storybook`. Telemetry, crash reports and update notices SHALL be disabled in the Storybook configuration and in both scripts. Neither command SHALL need the network after dependencies are installed, and no font, script, style or image SHALL be loaded from a host outside the repository.

#### Scenario: Telemetry is off in three places

- **WHEN** the Storybook config and the two scripts are read
- **THEN** `core.disableTelemetry` is true, `STORYBOOK_DISABLE_TELEMETRY=1` is set and `--disable-telemetry` is passed

#### Scenario: No network reference

- **WHEN** the files of `packages/storybook` (without dependencies) are scanned
- **THEN** they contain no `http://` or `https://` URL except the Figma link parameter

#### Scenario: Build without network

- **WHEN** `pnpm build-storybook` runs with the network disabled after `pnpm install`
- **THEN** it succeeds and the output uses the Geist files from `packages/design-system/src/fonts`

### Requirement: Every component in both themes with tokens only

There SHALL be one story file in `packages/storybook/stories/` for every component exported by `@paneloom/design-system`, showing each state of the component. The preview SHALL offer light, dark and side-by-side themes through the `data-theme` attribute, with the token CSS built from `packages/catalog/tokens/export`. Story files and Storybook configuration SHALL use token variables for every colour, size and font and SHALL NOT declare their own values.

#### Scenario: A new export needs a story

- **WHEN** `index.ts` of the design system exports a component without a story file
- **THEN** the test fails and names the component

#### Scenario: Theme switch

- **WHEN** the theme is set to dark
- **THEN** `data-theme="dark"` is set on the preview root and the components use the dark token values

#### Scenario: No own values

- **WHEN** a story file contains a hex colour, `rgb(` or a `font-family` declaration
- **THEN** the test fails

### Requirement: No leak into the app or the image

`@paneloom/storybook` SHALL be private, SHALL have only development dependencies (and workspace references), SHALL NOT be a dependency of any other package and SHALL NOT be copied into the container image. `@paneloom/design-system` and `@paneloom/frontend` SHALL have no Storybook dependency. Adding the package SHALL NOT add a CI job.

#### Scenario: No dependants

- **WHEN** the workspace dependency edges are listed
- **THEN** no package depends on `@paneloom/storybook`

#### Scenario: Image untouched

- **WHEN** the Dockerfile is read
- **THEN** it does not name `packages/storybook`

### Requirement: Pinned exact versions

The package SHALL pin `storybook` and `@storybook/react-vite` to exact versions that satisfy the release-age policy and whose peer ranges include the repository's `vite`, `react` and `typescript` versions. The release-age policy SHALL NOT be bypassed (no `minimumReleaseAgeExclude`).

#### Scenario: Exact pins

- **WHEN** the manifest of the package is read
- **THEN** every dependency version is exact, with no range prefix

#### Scenario: Policy intact

- **WHEN** `pnpm-workspace.yaml` is read
- **THEN** it contains no `minimumReleaseAgeExclude`
