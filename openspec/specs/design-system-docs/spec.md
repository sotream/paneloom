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

### Requirement: Hover and focus are shown and documented as surface-hover

The Storybook checks and the documents SHALL name `surface-hover` for every hover and focus fill and `surface-sunken` only for a recessed surface. The checks are the tester's files and the tester updates them; this requirement says what they assert.

In `packages/storybook/test/tester-storybook-checks.test.ts`: the token list read from the page SHALL include `color-surface-hover`; the `BarRow` hover check SHALL assert that every cell of the hovered row is `color-surface-hover` with `radius-control` and the label `text-default`; the `DataTable` hover check SHALL assert that every cell of the hovered row is `color-surface-hover` (the first cell rounded on the left, the last on the right), that the cells of other rows and the header have no fill and are not `color-surface-hover`; the `Other` row evidence check (the "8.1" check) and the `series-other` check SHALL read the hovered row's background as `color-surface-hover` and assert the `data-series-other` bar against it at least 3:1, in both themes; and a check SHALL assert that `color-surface-hover` equals `color-surface-sunken` in the light theme and differs from it, lighter than `color-surface-default` and `color-surface-popover`, in the dark theme.

The story documents `AlertRow` and `DayPicker` SHALL say "hover for `surface-hover`" and their forced-hover styles (`.force-hover .pl-jobs__row`, `.force-hover .pl-day`) SHALL use `var(--color-surface-hover)`. Prose that describes a hover or focus fill in `packages/design-system/src` (the comment on `ComboboxOption` and the comment above the jobs row in `alerts.css`) SHALL say `surface-hover`.

`docs/design-system.md` SHALL state, in one line of the section "Interaction": `surface-hover` is the only hover and focus fill (`surface-sunken` in the light theme, `#2D2E32` in the dark theme); `surface-sunken` is a recessed surface. The same section SHALL say that `--color-surface-hover` and the dark `text-subtle` (`#99968F`) and `data-series-other` (`#7B7975`) values come from the designer's export of 6 December, not from an interim file.

#### Scenario: BarRow hover check

- **WHEN** the `BarRow` story is hovered in the light and the dark theme
- **THEN** the check asserts `color-surface-hover` as the row's fill and fails if it reads `color-surface-sunken` in the dark theme

#### Scenario: DataTable hover check

- **WHEN** a body row of the `DataTable` story is hovered in both themes
- **THEN** the check asserts `color-surface-hover` on every cell of the row and no fill on the header cells

#### Scenario: Other row check in both themes

- **WHEN** the `Other` row of the folded `BarChart` story is hovered in the light and the dark theme
- **THEN** its background is `color-surface-hover` and the bar is at least 3:1 against it (the ratios of "Contrast on the hover fill")

#### Scenario: Story documents

- **WHEN** the `AlertRow` and `DayPicker` stories are read
- **THEN** their descriptions say `surface-hover` for hover and no description says `surface-sunken` for a hover or focus fill

#### Scenario: The roles line

- **WHEN** `docs/design-system.md` is read
- **THEN** its "Interaction" section says that `surface-hover` is the only hover and focus fill and `surface-sunken` a recessed surface
