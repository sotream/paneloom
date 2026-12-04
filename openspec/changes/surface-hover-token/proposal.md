## Why

Issue #804 (the designer's decision). `surface-sunken` does two jobs: a recessed surface (the person's chat bubble, the scope chip, read-only fields, the SourceCard icon tile, the Switch track) and, in about 20 selectors of `packages/design-system/src/styles`, the hover and focus fill. Changing one changes the other. In the dark theme it is also wrong for hover: `surface-sunken` (`#18191B`) is darker than `surface-default` (`#1E1F22`), so a hovered row sinks instead of lifting, and inside a menu (`surface-popover`, `#26272B`) the hover is darker than the menu itself.

Read on `main` (5ffeb84a): every selector the issue lists exists and uses `surface-sunken` today, except the chat change row `.pl-summary__row` (`chat.css`), which uses `accent-wash` for hover and focus. `surface-hover` is in neither `packages/catalog/tokens/export/color.*.json` nor any stylesheet.

## What Changes

- New token `color-surface-hover`: light is an alias of `surface-sunken` (no visual change), dark is `#2D2E32`. It arrives with the designer's next export (it is already in Figma); the export is replaced whole, not edited.
- Every hover, focus, highlight and open-row fill that uses `surface-sunken` moves to `surface-hover` (the list is in the `theme-tokens` delta). Two selectors the issue did not list move too: `.pl-filter-menu-item--highlighted` (`filter.css`, the highlighted item of a single-choice menu) and `.pl-jobs__row[data-selected]` (`run-history.css`, the open job row, the same role as `.pl-activity__row[data-open]`).
- Recessed uses stay on `surface-sunken`, including `.pl-field-native--readonly:hover`.
- `.pl-summary__row` hover and focus move from `accent-wash` to `surface-hover`, as the issue asks.
- Storybook checks (BarRow, DataTable, the Other row and its 3:1 check), the AlertRow and DayPicker story documents and one line of `docs/design-system.md` follow.
- Contrast: in the dark theme `#2D2E32` gives `text-default` 11.27:1 and `text-muted` 6.69:1, but `text-subtle` 4.31:1 (rule 4.5:1) and the `Other` bar 2.91:1 (rule 3:1). See `design.md`: a decision is needed before approval.

## Capabilities

### Modified Capabilities

- `theme-tokens`: `surface-hover` token and rule, contrast on it (ADDED).
- `design-system-docs`: what the Storybook checks assert, the story documents and the roles line (ADDED).
- `bar-chart` (`BarRow`), `data-table` (`TableHeaderCell`, `DataTable`), `widget-inspector` (`Tabs`), `filter-controls` (`FilterTrigger`, `FilterPopover`, `A single choice is a Select with a Menu`, `Select-only combobox semantics`), `form-components` (`The native select`, `Options with trailing text and a check`, `Combobox and ComboboxMenu`, `Options with a description line`), `alert-components` (`DayPicker and DayToggle`, `The list rows`): `surface-sunken` on hover, focus or active becomes `surface-hover`; every scenario keeps its name.

## Impact

`packages/catalog/tokens/export/color.light.json` and `color.dark.json` (new designer export), the 13 stylesheets of `packages/design-system/src/styles` named in `theme-tokens`, comments in `Combobox.tsx` and `alerts.css`, design-system tests that read these rules, `packages/storybook` stories (`AlertRow`, `DayPicker`), `docs/design-system.md`, `CHANGELOG.md`. The tester updates `packages/storybook/test/tester-storybook-checks.test.ts`. No component API, no behaviour and no light-theme pixel changes.
