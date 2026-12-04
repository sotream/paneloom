## ADDED Requirements

### Requirement: surface-hover is the hover and focus fill

The colour collection SHALL define `color-surface-hover` (Figma collection `color`, scopes frame fill and shape fill). In the light theme it SHALL be an alias of `surface-sunken` (`{color.surface-sunken}`, so `#f0e7dc`; no visual change). In the dark theme it SHALL be `#2D2E32`, lighter than `surface-default` (`#1E1F22`) and than `surface-popover` (`#26272B`), so a hovered row lifts on the page and inside a menu. Both values come from the designer's export (`packages/catalog/tokens/export/color.light.json` and `color.dark.json`, replaced whole by a new export in the same pull request that moves the selectors; the files SHALL NOT be edited by hand), and the token build SHALL emit `--color-surface-hover` in `:root` and, for the dark value, in both dark blocks.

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

- **WHEN** the token build runs on the new export
- **THEN** `tokens.css` defines `--color-surface-hover` as the light `surface-sunken` value in `:root` and as `#2D2E32` in both dark blocks, and the drift tests that read the export know the token

### Requirement: Contrast on the hover fill

The design system SHALL keep its contrast rules on every hovered or focused row, in both themes: `text-default` and `text-muted` on `surface-hover` at least 4.5:1, `text-subtle` on `surface-hover` at least 4.5:1 where a subtle text sits on a hovered row (an option's trailing text and description, a count, a secondary line of a row), and the `data-series-other` bar on the hovered `BarRow` at least 3:1 (WCAG 1.4.11). A test SHALL read both themes from the export and compute these ratios from the token values.

Computed from the export with the dark value `#2D2E32`: light (`surface-hover` is `#f0e7dc`) `text-default` 14.55:1, `text-muted` 7.38:1, `text-subtle` 4.78:1, `data-series-other` (`#8c7f73`) 3.18:1; dark `text-default` (`#ECEAE4`) 11.27:1, `text-muted` (`#B9B6AE`) 6.69:1, `text-subtle` (`#94918A`) 4.31:1, `data-series-other` (`#767470`) 2.91:1. The last two dark numbers are below the rules (4.5:1 and 3:1); the rules stay and the dark value is the open decision named in `design.md` before this change is approved.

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
- **THEN** every ratio is at least 3:1, as it already is on `surface-sunken`
