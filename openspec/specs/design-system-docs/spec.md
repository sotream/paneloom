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

### Requirement: Story groups

Every story title in `packages/storybook/stories` SHALL start with one of seven groups, and the sidebar SHALL show "Introduction" first and then the groups in this order, each with its stories in the order of the table (the sort is `storySorts[0].order` in `.storybook/main.ts`, written out in full). Only the group is added to a title; the component's own name SHALL NOT change.

| Group | Stories, in order |
| --- | --- |
| Foundations | Colors, Typography, Spacing & sizes, Motion, Icons, Logo, Illustrations |
| Actions | Button, IconButton, CopyButton, ShowQuery, Menu |
| Forms | TextField, SearchField, PasswordField, FormField, SearchableSelect, Combobox, Checkbox, Radio, Switch, SegmentedControl, DayPicker, RecipientsField, FileDrop |
| Navigation | AppNav, NavItem, PageHeader, Tabs |
| Feedback | Dialog, Notice, Tooltip, EmptyState, JobState, CountBadge, Disclosure |
| Widgets | WidgetShell, AlertBell, KpiCard, Delta, Sparkline, ThresholdMeter, BarChart, LineChart, DataTable, DataNote, Filter, DateFilter |
| Product | Chat, IdeaCard, SourceChoiceCard, InspectorPanel, ChoiceSource, DashboardCard, LayoutThumbnail, SourceCard, AlertsPanel, AlertRow, RunHistoryPanel, ActivityRow, GrantRow, LevelSelect, Share, VersionRow, Version history, SettingsRow, Identifier |

`SearchField` (the story of issue #878, `dashboards-page-tools`) SHALL be in Forms, after `TextField`. A story that is in no row of the table SHALL fail the check below, so a new component names its group.

`Dialog` SHALL keep one story per dialog type, the scrim ones, the phone one and the viewport ones (`Confirm`, `Danger`, `Connect`, `ConnectTestResult`, `Upload`, `Token`, `InformationOnly`, `LongContent`, the six `...OverScrim`, `Phone`, `Viewport`, and the Currency, Report, ReportNew, Webhook and WebhookSecret ones). The Share stories (the `Share...` ones) SHALL move to the component "Share" in Product, and the version list ones (the `List...` ones) to the component "Version history" in Product. The Checkbox story SHALL move out of `AlertsPanel` to Forms / Checkbox, and the illustrations out of `EmptyState` to Foundations / Illustrations. The stories that only list icons (in `AlertBell`, `Chat`, `Filter`, `GrantRow`, `DateFilter` and `Combobox`) SHALL be removed where no test needs them, since Foundations / Icons has every icon; a test that needs one keeps it, named in the change's tasks.

A story that moves or gets a group SHALL keep its old id: the meta of the file SHALL set `id` to the old id prefix (a `Dialog` story stays `dialog--confirm`, a Share story that moved out of `Dialog` stays `dialog--share-restricted`), so that tests and links that open stories by id keep working. A check that compares the title of a story SHALL be updated to the new title.

#### Scenario: The sidebar

- **WHEN** the built Storybook's `index.json` is read
- **THEN** the top level entries are "Introduction", then "Foundations", "Actions", "Forms", "Navigation", "Feedback", "Widgets", "Product" in that order, and each group lists its components in the order of the table

#### Scenario: Names unchanged

- **WHEN** the titles of the stories are compared with the names before this change
- **THEN** each component name is the same and only the group before it is new ("Actions/Button", "Widgets/KpiCard", "Product/Share")

#### Scenario: Old ids still open

- **WHEN** the stories `dialog--confirm`, `dialog--share-restricted`, `dialog--list-many-days` and `button--disabled` are opened by id
- **THEN** each renders, with its old id

#### Scenario: Dialog is trimmed

- **WHEN** the stories of `Feedback/Dialog` are listed
- **THEN** there is no Share story and no list (version history) story among them, and each moved story is under `Product/Share` or `Product/Version history`

#### Scenario: A story with no group

- **WHEN** a story file has a title that does not start with a group, or a component that is not in the table
- **THEN** the storybook test fails and names the file

### Requirement: Foundations pages

The group Foundations SHALL hold the pages Colors, Typography, Spacing & sizes, Motion, Icons, Logo and Illustrations. Colors, Typography and Spacing & sizes SHALL be built from `packages/catalog/tokens/export` (the same files the token CSS is built from), read at build time, and SHALL NOT hold a list of tokens or values written by hand in a story. Each value shown SHALL carry its token name (for example `color-surface-canvas`, `space-4`, `radius-control`). Colors SHALL show every colour token in the light and the dark theme side by side (the `data-theme` rule of the preview, not the toolbar), grouped as the export groups them (colour, data). Typography SHALL show every text style with its name, size, line height and weight, and a sample line. Spacing & sizes SHALL show the space, size, radius and layout tokens (`layout-page-inset` and the other layout tokens of the export) with a sample of each length. Motion SHALL keep its current stories and SHALL show, above them, the motion tokens of the export (durations, easings, stagger) with their names and values.

#### Scenario: Colors

- **WHEN** Foundations / Colors is open
- **THEN** every colour token of the export is listed once in the light and once in the dark theme, side by side, each swatch with its token name and its value

#### Scenario: A new token appears

- **WHEN** a token is added to the export and Storybook is built
- **THEN** it is on its page with its name and no story file changed

#### Scenario: No list by hand

- **WHEN** the files of the three pages are scanned
- **THEN** they hold no hex colour, `rgb(` or token value, and read the export through one shared reader

#### Scenario: Motion on top

- **WHEN** Foundations / Motion is open
- **THEN** the motion tokens (durations, easings, stagger) with their names and values come first, and the existing motion stories follow

### Requirement: The AI contract story

`KpiCard`, `LineChart`, `BarChart`, `DataTable` and `Filter` SHALL each have a first story named "Contract" (first in the component, before every other story; `storySort`), under Widgets. The story SHALL be generated from the component's entry in `@paneloom/catalog` (`catalog[name]`), the same entry the model's prompt is built from, and SHALL NOT hold a copy of its text or values. It SHALL show:

1. when to use it: the entry's `usage`, word for word;
2. the size on the grid: the smallest and the largest (`size.min` and `size.max`, as "<w> x <h>" columns by rows);
3. the data it takes: the number of measures (`data.measures` min to max), the number of dimensions (`data.dimensions` min to max) and their kind (`kind`: any, time, plain, each with its meaning in a short line: a bucket optional, a bucket required, no bucket), and `data.maxTotal`;
4. what the model may set (the schema): every key of `props`, with its allowed values (the options of an enumeration, the number and text limits, which keys are required), and the `variants` with the first marked as the default;
5. the limits the validator checks outside the props schema (`dashboard-validation`), for this component: the total of measures and dimensions (`data.maxTotal`), the grid's column count and the layout rules, and for `Filter` that `targets` name other widgets that are not Filters. They are read from the catalog's exports, not retyped.

Next to the contract (beside it where the width allows, under it on a narrow screen) the story SHALL show the component in its default state in a frame of its smallest size. The story SHALL NOT change any catalog entry, the prompt or any prompt text; it only reads the catalog. Props SHALL be read from the entry's `props` schema (see `design.md`), not retyped.

#### Scenario: Contract matches the catalog

- **WHEN** the Contract story of each of the five components is open
- **THEN** it shows that entry's `usage` word for word, its smallest and largest size, its measures, dimensions, kind and maximum total, each prop key with its allowed values, the variants, and the limits outside the schema

#### Scenario: First story

- **WHEN** the stories of `Widgets/KpiCard` are listed
- **THEN** "Contract" is first

#### Scenario: A change in the catalog

- **WHEN** a value in the catalog changes (for example the largest size of `LineChart`) and Storybook is built
- **THEN** the Contract shows the new value and no story file changed

#### Scenario: The component beside it

- **WHEN** the Contract of `DataTable` is open
- **THEN** a `DataTable` in its default state is shown next to the text

#### Scenario: Prompt untouched

- **WHEN** the change is applied
- **THEN** no file of `packages/model`, no prompt text and no catalog entry (`usage`, sizes, data, props) is different (a named constant for a validator limit may be added), and the prompt-builder and eval inputs are the same
