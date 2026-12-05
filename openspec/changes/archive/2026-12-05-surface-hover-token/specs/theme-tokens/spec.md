## ADDED Requirements

### Requirement: surface-hover is the hover and focus fill

The colour collection SHALL define `color-surface-hover` (Figma collection `color`, scopes frame fill and shape fill). In the light theme it SHALL be an alias of `surface-sunken` (`{color.surface-sunken}`, so `#f0e7dc`; no visual change). In the dark theme it SHALL be `#2D2E32`, lighter than `surface-default` (`#1E1F22`) and than `surface-popover` (`#26272B`), so a hovered row lifts on the page and inside a menu. The token is not in the designer's export yet. Until her next export (which brings it together with `surface-action-soft` and `surface-action-soft-hover`), it is defined in `packages/design-system/src/styles/pending-tokens.css` under "surface-hover is interim until the export has it"; the export files SHALL NOT be edited by hand.

`surface-hover` SHALL be the only fill of a hover, a keyboard focus (`:focus-visible`, `:focus-within`), a highlighted or active option and an open or active row. `surface-sunken` SHALL be a recessed surface only. No selector that sets a hover, focus, highlight or open-row state SHALL use `surface-sunken`.

The selectors that use `surface-hover` are, by file in `packages/design-system/src/styles`:

- `controls.css`: `.pl-button--secondary:hover`, `.pl-button--ghost:hover`, `.pl-button--ghost:focus-visible`, `.pl-icon-button:hover`, `.pl-icon-button:focus-visible`
- `menu.css`: `.pl-menu-item:hover`, `.pl-menu-item:focus-visible`
- `filter.css`: `.pl-filter-trigger:hover`, `.pl-filter-option:hover`, `.pl-filter-option:focus-visible`, `.pl-filter-menu-item--highlighted`
- `combobox.css`: `.pl-option:hover`, `.pl-option[data-active]`, `.pl-option:focus-visible`
- `form.css`: `.pl-select > select option:hover`, `.pl-select > select option:focus-visible`
- `inspector.css`: `.pl-tabs__tab:hover`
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
- **THEN** none of them sets `background` or `background-color` to `var(--color-surface-sunken)`, and each of the selectors listed above sets it to `var(--color-surface-hover)`

#### Scenario: Recessed uses are kept

- **WHEN** the rules `.pl-msg--user .pl-msg__text`, `.pl-chip`, `.pl-field-native--readonly, .pl-field-native--readonly:hover`, `.pl-scard__tile` and `.pl-switch` are read
- **THEN** each still sets its fill to `var(--color-surface-sunken)`

#### Scenario: Token build

- **WHEN** `pending-tokens.css` is loaded after the token CSS
- **THEN** the stylesheets of the design system define `--color-surface-hover` as `var(--color-surface-sunken)` in `:root` and as `#2D2E32` in both dark blocks, and the drift tests know the token (see the interim requirement below)

### Requirement: Contrast on the hover fill

The design system SHALL keep its contrast rules on every hovered or focused row, in both themes: `text-default` and `text-muted` on `surface-hover` at least 4.5:1, `text-subtle` on `surface-hover` at least 4.5:1 where a subtle text sits on a hovered row (an option's trailing text and description, a count, a secondary line of a row), and the `data-series-other` bar on the hovered `BarRow` at least 3:1 (WCAG 1.4.11). A test SHALL compute these ratios from the effective token values of both themes: the export, with the two dark values of `pending-tokens.css` in place of the exported ones.

Dark `surface-hover` stays `#2D2E32` (the designer, #804). To meet the rules on it, three dark values change (`border-control` `#707177` becomes `#77787E`, see the decision in design.md) (the light theme is unchanged): `text-subtle` `#94918A` becomes `#99968F` and `data-series-other` `#767470` becomes `#7B7975`. Computed ratios (WCAG relative luminance):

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
- **THEN** every ratio is at least 3:1, as it already is on `surface-sunken`: light `#928274` on `#f0e7dc`, dark `#77787E` (the interim override, was the exported `#707177` at 2.79:1) on `#2D2E32` 3.08:1; on `surface-popover` 3.39, `surface-default` 3.75, `surface-sunken` 4.00

### Requirement: surface-hover is interim until the export has it

`packages/design-system/src/styles/pending-tokens.css` (the interim file of "A drawn token that is not exported yet is interim") SHALL define, with a comment that it is interim and that the designer owns the values:

- `--color-surface-hover: var(--color-surface-sunken)` in `:root`;
- in the dark theme, in both blocks the token build uses (`:root[data-theme="dark"]` and `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`, the same selectors and specificity as the generated `tokens.css`): `--color-surface-hover: #2D2E32`, and the three overrides of exported dark values, `--color-text-subtle: #99968F`, `--data-series-other: #7B7975` and `--color-border-control: #77787E`.

The file is imported by `packages/design-system/src/styles.css` after the other styles and SHALL load after `tokens.css`, so that at equal specificity the later declaration wins (the frontend and Storybook import the token CSS first). This is the repository's only way to override an exported value: the export is never edited, and `tokens.css` is generated. The export files SHALL NOT be edited. A test SHALL fail, naming the file and the block to delete, when the export defines `surface-hover`, and when the export's dark `text-subtle`, `data-series-other` or `border-control` is no longer `#94918A`, `#767470` or `#707177` (the designer's export has taken the new values, or other ones, and the override must go). The drift tests SHALL accept `--color-surface-hover` while the file defines it. `docs/design-system.md` and the story documents SHALL name the file as the interim home. The designer updates both values in Figma; the proper export follows in one pull request with `surface-action-soft` and `surface-action-soft-hover`.

#### Scenario: The interim definitions

- **WHEN** `pending-tokens.css` is read
- **THEN** it defines `--color-surface-hover` in `:root` and in both dark blocks, and `--color-text-subtle`, `--data-series-other` and `--color-border-control` in both dark blocks only, with the values above and the comment

#### Scenario: The overrides win in the dark theme

- **WHEN** the computed `--color-text-subtle` and `--data-series-other` are read under `data-theme="dark"` and under the dark `prefers-color-scheme`, with the token CSS and the styles loaded
- **THEN** they are `#99968F` and `#7B7975`; in the light theme they are the exported values

#### Scenario: The export arrives

- **WHEN** a new export defines `surface-hover`, or its dark `text-subtle`, `data-series-other` or `border-control` differs from `#94918A`, `#767470` or `#707177`
- **THEN** the test fails and names `pending-tokens.css` and the block to delete
