## MODIFIED Requirements

### Requirement: surface-hover is the hover and focus fill

The colour collection SHALL define `color-surface-hover` (Figma collection `color`, scopes frame fill and shape fill). In the light theme it SHALL be an alias of `surface-sunken` (`{color.surface-sunken}`, so `#f0e7dc`; no visual change). In the dark theme it SHALL be `#2D2E32`, lighter than `surface-default` (`#1E1F22`) and than `surface-popover` (`#26272B`), so a hovered row lifts on the page and inside a menu. The token comes from the designer's export of 6 December (`color.light.json`, `color.dark.json`); the export files SHALL NOT be edited by hand.

`surface-hover` SHALL be the only fill of a hover, a keyboard focus (`:focus-visible`, `:focus-within`), a highlighted or active option and an open or active row. `surface-sunken` SHALL be a recessed surface only. No selector that sets a hover, focus, highlight or open-row state SHALL use `surface-sunken`.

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
- **THEN** none of them sets `background` or `background-color` to `var(--color-surface-sunken)`, and each of the selectors listed above sets it to `var(--color-surface-hover)`

#### Scenario: Recessed uses are kept

- **WHEN** the rules `.pl-msg--user .pl-msg__text`, `.pl-chip`, `.pl-field-native--readonly, .pl-field-native--readonly:hover`, `.pl-scard__tile` and `.pl-switch` are read
- **THEN** each still sets its fill to `var(--color-surface-sunken)`

#### Scenario: Token build

- **WHEN** the token CSS is generated from the export
- **THEN** it defines `--color-surface-hover` as `var(--color-surface-sunken)` in `:root` and as `#2D2E32` in both dark blocks
