## ADDED Requirements

### Requirement: Hover and focus are shown and documented as surface-hover

The Storybook checks and the documents SHALL name `surface-hover` for every hover and focus fill and `surface-sunken` only for a recessed surface. The checks are the tester's files and the tester updates them; this requirement says what they assert.

In `packages/storybook/test/tester-storybook-checks.test.ts`: the token list read from the page SHALL include `color-surface-hover`; the `BarRow` hover check SHALL assert that every cell of the hovered row is `color-surface-hover` with `radius-control` and the label `text-default`; the `DataTable` hover check SHALL assert that every cell of the hovered row is `color-surface-hover` (the first cell rounded on the left, the last on the right), that the cells of other rows and the header have no fill and are not `color-surface-hover`; the `Other` row evidence check (the "8.1" check) and the `series-other` check SHALL read the hovered row's background as `color-surface-hover` and assert the `data-series-other` bar against it at least 3:1, in both themes; and a check SHALL assert that `color-surface-hover` equals `color-surface-sunken` in the light theme and differs from it, lighter than `color-surface-default` and `color-surface-popover`, in the dark theme.

The story documents `AlertRow` and `DayPicker` SHALL say "hover for `surface-hover`" and their forced-hover styles (`.force-hover .pl-jobs__row`, `.force-hover .pl-day`) SHALL use `var(--color-surface-hover)`. Prose that describes a hover or focus fill in `packages/design-system/src` (the comment on `ComboboxOption` and the comment above the jobs row in `alerts.css`) SHALL say `surface-hover`.

`docs/design-system.md` SHALL state, in one line of the section "Interaction": `surface-hover` is the only hover and focus fill (`surface-sunken` in the light theme, `#2D2E32` in the dark theme); `surface-sunken` is a recessed surface. The same section SHALL say that `--color-surface-hover` and the dark `text-subtle` (`#99968F`) and `data-series-other` (`#7B7975`) values are interim in `pending-tokens.css` until the designer's export.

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
