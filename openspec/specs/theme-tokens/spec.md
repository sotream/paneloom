# theme-tokens Specification

## Purpose
TBD - created by archiving change add-theme-tokens-and-widget-states. Update Purpose after archive.

## Requirements

### Requirement: A dark theme from a second token file

`tokensToCss` SHALL accept an optional second token tree for the dark theme. The first tree stays the base and the light theme. The output SHALL contain the base in `:root`, and, when the dark tree has at least one value that differs from the base, the differing tokens in `:root[data-theme="dark"]` and in `@media (prefers-color-scheme: dark)` under `:root:not([data-theme="light"])`. Without a dark tree, or when no value differs, the output SHALL be identical to the output for the base alone.

#### Scenario: Only differences are written

- **WHEN** the dark tree repeats a token with the base value and changes another
- **THEN** only the changed token appears in the dark blocks

#### Scenario: A user choice wins

- **WHEN** the output is read
- **THEN** the media query block excludes `[data-theme="light"]` and the attribute blocks cover `dark`

#### Scenario: No dark file, no change

- **WHEN** the committed `tokens/tokens.json` is converted with no dark tree
- **THEN** the output equals the output of the previous version byte for byte

### Requirement: A dark token must exist in the base

A dark token whose path is not in the base SHALL be an error naming the path. Name segments and values in the dark tree SHALL follow the same rules as the base, and an alias SHALL point to a token that exists in the base.

#### Scenario: Invented token

- **WHEN** the dark tree has `color.accent.x` and the base does not
- **THEN** `TokenError` names `color.accent.x`

#### Scenario: Bad alias in dark

- **WHEN** a dark value is an alias to an unknown token
- **THEN** `TokenError` names the token and the target

### Requirement: The command reads the dark file

The token command SHALL read `tokens.dark.json` beside the input file when it exists, or a path given as a third argument, and SHALL leave no output file when any input is invalid.

#### Scenario: Invalid dark file

- **WHEN** the dark file contains an invented token
- **THEN** the command exits non-zero, names the token and writes no output

### Requirement: A drawn token that is not exported yet is interim

When the designer's components use a token that the committed export does not yet have, the design system MAY define it in one file, `packages/design-system/src/styles/pending-tokens.css`, with exactly the drawn values and a comment that it is interim and that the designer owns the value. This SHALL apply to `page-title` (24/32 px, weight 500, letter spacing -1%) and `heading` (16/24 px, weight 500) only until the export defines them. A test SHALL fail when `packages/catalog/tokens/export/typography.json` defines `page-title` or `heading`, naming the file to delete. The export itself SHALL NOT be edited by hand. Since the export of 6 December (#804) the file does not exist; a new interim token brings it back, with its own guard test.

#### Scenario: Interim values

- **WHEN** `pending-tokens.css` is read
- **THEN** it defines `--typography-page-title-*` and `--typography-heading-*` with the values above and the comment

#### Scenario: The export arrives

- **WHEN** a new export defines `heading`
- **THEN** the test fails and names `pending-tokens.css`, and deleting the block makes it pass

#### Scenario: The export is untouched

- **WHEN** this change's files are compared with `packages/catalog/tokens/export`
- **THEN** no file of the export differs

### Requirement: Light neutrals are warm

The light color and data collections SHALL be the designer's warm-neutral export. Every changed light token SHALL keep its relative luminance within 0.003 of the previous value, `text-subtle` SHALL have a contrast of at least 4.5:1, and `border-control` and `series-other` of at least 3:1, on `surface-canvas`, `surface-default` and `surface-sunken`, and the dark files SHALL be unchanged.

#### Scenario: Dark is untouched

- **WHEN** the change is applied
- **THEN** `color.dark.json`, `data.dark.json` and every non-light token file are byte-identical to `main`

#### Scenario: Contrast holds

- **WHEN** the contrast of `text-subtle`, `border-control` and `series-other` is computed on the three light surfaces
- **THEN** the minimums are at least 4.78:1, 3.03:1 and 3.18:1, and a test asserts the 4.5:1 and 3:1 floors

#### Scenario: Complete data set

- **WHEN** the light and dark `data` token paths are compared
- **THEN** every dark path exists in light, including `series-other`, and the token build succeeds

### Requirement: accent-illustration is illustration-only

`color.accent-illustration` SHALL exist in the light theme and generate `--color-accent-illustration`. `color.dark.json` SHALL give it the dark value `#FF6A3D` (the value of `accent-fill`, the placeholder Figma has) until the designer sends dark values for the illustrations. It SHALL be referenced only by the illustration files of `illustrations` and the module that draws them, never by a component's style, a control, a story's own markup or a screen, and its documentation SHALL say it is for illustrations only because it does not reach 3:1 on the light surfaces.

#### Scenario: Unused

- **WHEN** the source tree is searched for `accent-illustration` outside the token files, generated CSS, tests, docs, `packages/design-system/src/illustrations/` and the module that draws them
- **THEN** there is no match

#### Scenario: A dark placeholder

- **WHEN** the tokens are converted with `color.dark.json`
- **THEN** `--color-accent-illustration` is `#FF6A3D` in the dark blocks

### Requirement: Old light literals are reported, not rewritten blindly

A repository search for the old light hex values and `rgba(103,100,92,…)` SHALL be run, and a hit SHALL be replaced by its variable only if it maps to exactly one token and is clearly that token written as a literal. Every other hit SHALL be listed in the pull request description with file and line and left unchanged. Dark-theme values SHALL NOT be changed.

#### Scenario: Ambiguous hit

- **WHEN** `#F8F6F1` or `#17181A` appears and could be more than one token
- **THEN** it is listed in the PR description and not replaced

### Requirement: surface-hover is the hover and focus fill

The colour collection SHALL define `color-surface-hover` (Figma collection `color`, scopes frame fill and shape fill). In the light theme it SHALL be an alias of `surface-sunken` (`{color.surface-sunken}`, so `#f0e7dc`; no visual change). In the dark theme it SHALL be `#2D2E32`, lighter than `surface-default` (`#1E1F22`) and than `surface-popover` (`#26272B`), so a hovered row lifts on the page and inside a menu. The token comes from the designer's export of 6 December (`color.light.json`, `color.dark.json`); the export files SHALL NOT be edited by hand.

`surface-hover` SHALL be the only fill of a hover, a keyboard focus (`:focus-visible`, `:focus-within`), a highlighted or active option and an open or active row. `surface-sunken` SHALL be a recessed surface only. No selector that sets a hover, focus, highlight or open-row state SHALL use `surface-sunken`, except the open row of Activity with its details, which the mockup draws recessed.

The selectors that use `surface-hover` are, by file in `packages/design-system/src/styles`:

- `controls.css`: `.pl-button--secondary:hover`, `.pl-button--ghost:hover`, `.pl-button--ghost:focus-visible`, `.pl-icon-button:hover`, `.pl-icon-button:focus-visible`
- `menu.css`: `.pl-menu-item:hover`, `.pl-menu-item:focus-visible`
- `filter.css`: `.pl-filter-trigger:hover`, `.pl-filter-option:hover`, `.pl-filter-option:focus-visible`, `.pl-filter-menu-item--highlighted`
- `combobox.css`: `.pl-option:hover`, `.pl-option[data-active]`, `.pl-option:focus-visible`
- `form.css`: `.pl-select > select option:hover`, `.pl-select > select option:focus-visible`
- `app-nav.css`: `.pl-nav-item:hover` (with a 2 px `border-strong` line on its bottom edge, see `app-navigation` "Top bar")
- `inspector.css`: `.pl-tabs__tab:hover` (with a 2 px `border-strong` line on its bottom edge, see `widget-inspector` "Tabs")
- `date-filter.css`: `.pl-date-preset:hover`, `.pl-date-preset:focus-visible`, `.pl-cal-day:hover`
- `alerts.css`: `.pl-day:hover`, `.pl-alert-item__open:hover`, `.pl-jobs__row:hover`, and the comment above the jobs row that says "surface-sunken on hover"
- `run-history.css`: `.pl-jobs__row[data-selected]` (the row of the job whose panel is open)
- `data-table.css`: `.pl-th:hover`, `.pl-th:focus-within`, `.pl-table__table tbody tr:hover > .pl-td`
- `bar-chart.css`: `.pl-bar-row:hover`
- `activity.css`: `.pl-activity__row:hover`, `.pl-activity__row[data-open]`
- `chat.css`: `.pl-summary__row:hover` and `.pl-summary__row:focus-visible` (they use `accent-wash` today and move to `surface-hover`; the chat states are restyled later and keep this token)

These uses SHALL stay on `surface-sunken` because they are recessed surfaces: the person's chat bubble (`.pl-msg--user .pl-msg__text`), the scope chip (`.pl-chip`), `.pl-field-native--readonly` including its `:hover` (it is read-only, not hover), the SourceCard icon tile (`.pl-scard__tile`), the Switch track (`.pl-switch`), the sticky data-table header (`.pl-table__scroll--auto .pl-th`), `JobState`, `RecipientChip`, `Notice`, the `ThresholdMeter` rail, the account avatar, `LayoutThumbnail`, the choice-source chip, the dialog and run-history detail panels, version and grant lists, widget-state code and hint blocks, the sign-in canvas, and the plain `th`, `pre`, `.report-preview`, `.history__list` and `.choices__list` of `packages/frontend`.

#### Scenario: Light theme is unchanged

- **WHEN** the light theme's `--color-surface-hover` is compared with `--color-surface-sunken`
- **THEN** they are the same value (`#f0e7dc`) and every hover and focus fill of the light theme is pixel-identical to before the change

#### Scenario: Dark theme lifts

- **WHEN** the dark theme's `--color-surface-hover` is read
- **THEN** it is `#2D2E32`, lighter than `--color-surface-default` and than `--color-surface-popover`, and a hovered `.pl-menu-item` inside a menu on `surface-popover` is lighter than the menu

#### Scenario: No state selector uses surface-sunken

- **WHEN** every rule of the stylesheets of `packages/design-system/src/styles` is parsed and each selector that contains `:hover`, `:focus`, `:focus-visible`, `:focus-within`, `[data-active]`, `[data-open]`, `[data-selected]` or `--highlighted` is read
- **THEN** none of them but the open Activity row sets `background` or `background-color` to `var(--color-surface-sunken)`, and each of the selectors listed above sets it to `var(--color-surface-hover)`

#### Scenario: Recessed uses are kept

- **WHEN** the rules `.pl-msg--user .pl-msg__text`, `.pl-chip`, `.pl-field-native--readonly, .pl-field-native--readonly:hover`, `.pl-scard__tile` and `.pl-switch` are read
- **THEN** each still sets its fill to `var(--color-surface-sunken)`

#### Scenario: Token build

- **WHEN** the token CSS is generated from the export
- **THEN** it defines `--color-surface-hover` as `var(--color-surface-sunken)` in `:root` and as `#2D2E32` in both dark blocks

### Requirement: Contrast on the hover fill

The design system SHALL keep its contrast rules on every hovered or focused row, in both themes: `text-default` and `text-muted` on `surface-hover` at least 4.5:1, `text-subtle` on `surface-hover` at least 4.5:1 where a subtle text sits on a hovered row (an option's trailing text and description, a count, a secondary line of a row), and the `data-series-other` bar on the hovered `BarRow` at least 3:1 (WCAG 1.4.11). A test SHALL compute these ratios from the token values of both themes in the export.

Dark `surface-hover` stays `#2D2E32` (the designer, #804). The export of 6 December carries the three dark values that meet the rules on it (`border-control` `#77787E`, `text-subtle` `#99968F`, `data-series-other` `#7B7975`; they replaced `#707177`, `#94918A` and `#767470`; the light theme is unchanged). Computed ratios (WCAG relative luminance):

| Dark pair | on surface-hover `#2D2E32` | on surface-default `#1E1F22` | on surface-popover `#26272B` | on surface-sunken `#18191B` | Rule |
| --- | --- | --- | --- | --- | --- |
| `text-default` `#ECEAE4` | 11.27 | 13.70 | 12.40 | 14.62 | 4.5 |
| `text-muted` `#B9B6AE` | 6.69 | 8.13 | 7.36 | 8.68 | 4.5 |
| `text-subtle` `#99968F` (was `#94918A`) | 4.59 (was 4.31) | 5.58 (5.24) | 5.05 (4.74) | 5.96 (5.59) | 4.5 |
| `data-series-other` `#7B7975` (was `#767470`) | 3.12 (was 2.91) | 3.79 (3.53) | 3.43 (3.20) | 4.05 (3.77) | 3 |

Every cell meets its rule; none drops below it. Light theme (unchanged, `surface-hover` `#f0e7dc`): `text-default` 14.55, `text-muted` 7.38, `text-subtle` 4.78, `data-series-other` (`#8c7f73`) 3.18. In the dark theme `surface-hover` against `surface-default` is 1.22:1 and against `surface-popover` 1.10:1 (the reason `#292A2E`, 1.04:1 on the popover, was rejected). `text-muted` stays well above `text-subtle`, so the hierarchy holds. Two dark tokens alias `text-subtle` (`icon-subtle`, `data-semantic-neutral`) and follow it through `var()`; the new value is lighter, so their contrast on the dark surfaces above only rises (to the `text-subtle` row).

#### Scenario: Text on the hover fill

- **WHEN** `text-default` and `text-muted` are measured on `surface-hover` in the light and the dark theme
- **THEN** every ratio is at least 4.5:1 (light 14.55 and 7.38, dark 11.27 and 6.69)

#### Scenario: Subtle text on the hover fill

- **WHEN** `text-subtle` is measured on `surface-hover` in the light and the dark theme
- **THEN** every ratio is at least 4.5:1

#### Scenario: The Other bar on hover

- **WHEN** the `data-series-other` bar of the hovered `Other` row is measured against `surface-hover` in the light and the dark theme
- **THEN** every ratio is at least 3:1, and at rest it is still at least 3:1 on `surface-default`

#### Scenario: Border of a control on the hover fill

- **WHEN** `border-control` is measured on `surface-hover` in both themes
- **THEN** every ratio is at least 3:1, as it already is on `surface-sunken`: light `#928274` on `#f0e7dc`, dark `#77787E` (the export of 6 December; the earlier `#707177` was 2.79:1) on `#2D2E32` 3.08:1; on `surface-popover` 3.39, `surface-default` 3.75, `surface-sunken` 4.00

### Requirement: surface-hover and the dark overrides come from the export

The designer's export of 6 December (#804) SHALL define `surface-hover`, `surface-action-soft` and `surface-action-soft-hover`, and, in the dark theme, `text-subtle` `#99968F`, `data-series-other` `#7B7975` and `border-control` `#77787E`. The design system SHALL NOT override or redefine any of them: `packages/design-system/src/styles/pending-tokens.css` does not exist, and the export files SHALL NOT be edited by hand. A test SHALL assert the exported values of the dark overrides and of `surface-hover`, so that a later export that changes them is noticed by the contrast tests of "Contrast on the hover fill".

#### Scenario: The values come from the export

- **WHEN** the generated token CSS is read
- **THEN** it defines `--color-surface-hover`, `--color-text-subtle` (dark `#99968F`), `--data-series-other` (dark `#7B7975`) and `--color-border-control` (dark `#77787E`), and no design-system stylesheet declares them

### Requirement: layout-page-inset is three media queries

The token `layout-page-inset` (designer's decision, #855) SHALL be the space from the window edge to the page's text line: 40 px from 1024 px, 24 px (`space-6`) from 640 to 1023 px, 16 px (`space-4`) below 640 px. The designer's export has no responsive modes and does not carry it (decision of the designer, 6 December), so it SHALL be defined in `packages/design-system/src/styles/app-shell.css` as three media queries; it is not interim. The export SHALL NOT be edited.

#### Scenario: The definitions

- **WHEN** `app-shell.css` is read
- **THEN** it defines `--layout-page-inset: var(--space-4)` in `:root`, `var(--space-6)` in `@media (min-width: 640px)` and `40px` in `@media (min-width: 1024px)`

#### Scenario: The values

- **WHEN** the computed `--layout-page-inset` is read at 1440, 1024, 1023, 640 and 639 px
- **THEN** it is 40, 40, 24, 24 and 16 px

#### Scenario: One definition

- **WHEN** the stylesheets are read
- **THEN** `.pl-appnav`, `.screen--page` and `.screen--tabbed` take their side space from `var(--layout-page-inset)`, and no other file declares it

### Requirement: surface-action-soft

The colour collection SHALL define `color-surface-action-soft` (light `#E6DACF`, dark `#34353A`) and `color-surface-action-soft-hover` (light `#D9CBBE`, dark `#3F4045`), the plate of the Ask AI send and Stop button and its hover and focus fill. They come from the designer's export of 6 December; the design system does not redefine them, and the export is not edited by hand. The designer owns the values.

#### Scenario: The values

- **WHEN** the tokens are read in the light and in the dark theme
- **THEN** they have the four values above

### Requirement: Motion of a change of mode uses the exported tokens

The export of 6 December defines `motion-duration-transition`, `motion-ease-emphasized`, `motion-duration-reveal`, `motion-ease-reveal` and `motion-stagger`. The design system SHALL NOT redefine them, and the two transitions of `dashboard-start-screen` SHALL use them, with `--motion-duration-base`, `--motion-ease-exit` and `--motion-duration-fast`, and no literal duration or curve.

#### Scenario: The values

- **WHEN** the design system styles are loaded
- **THEN** `--motion-duration-transition` is 800ms, `--motion-ease-emphasized` is `cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-duration-reveal` is 620ms, `--motion-ease-reveal` is `cubic-bezier(0.4, 0, 0.2, 1)` and `--motion-stagger` is 60ms
