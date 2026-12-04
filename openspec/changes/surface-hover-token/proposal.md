## Why

Issue #804 (the designer's decision). `surface-sunken` does two jobs: a recessed surface (the person's chat bubble, the scope chip, read-only fields, the SourceCard icon tile, the Switch track) and, in about 20 selectors of `packages/design-system/src/styles`, the hover and focus fill. Changing one changes the other. In the dark theme it is also wrong for hover: `surface-sunken` (`#18191B`) is darker than `surface-default` (`#1E1F22`), so a hovered row sinks instead of lifting, and inside a menu (`surface-popover`, `#26272B`) the hover is darker than the menu itself.

Read on `main` (5ffeb84a): every selector the issue lists exists and uses `surface-sunken` today, except the chat change row `.pl-summary__row` (`chat.css`), which uses `accent-wash` for hover and focus. `surface-hover` is in neither `packages/catalog/tokens/export/color.*.json` nor any stylesheet.

## What Changes

- New token `color-surface-hover`: light is an alias of `surface-sunken` (no visual change), dark is `#2D2E32`. It is not in the export yet; until the designer's later export (with `surface-action-soft` and `surface-action-soft-hover`) it is defined in `pending-tokens.css`. The export is not edited.
- Two dark values change so nothing drops below its contrast rule on the new fill (the designer's answer, #804): `text-subtle` `#94918A` becomes `#99968F` and `data-series-other` `#767470` becomes `#7B7975`. The light theme is unchanged. Both are interim overrides in `pending-tokens.css` until the export has them.
- Every hover, focus, highlight and open-row fill that uses `surface-sunken` moves to `surface-hover` (the list is in the `theme-tokens` delta). Two selectors the issue did not list move too (the designer agreed): `.pl-filter-menu-item--highlighted` (`filter.css`, the highlighted item of a single-choice menu) and `.pl-jobs__row[data-selected]` (`run-history.css`, the open job row, the same role as `.pl-activity__row[data-open]`).
- Recessed uses stay on `surface-sunken`, including `.pl-field-native--readonly:hover`.
- `.pl-summary__row` hover and focus move from `accent-wash` to `surface-hover`, as the issue asks and the designer confirmed (the visible change is intended in both themes).
- Storybook checks (BarRow, DataTable, the Other row and its 3:1 check), the AlertRow and DayPicker story documents and one line of `docs/design-system.md` follow.
- Contrast: on `#2D2E32` the dark theme gives `text-default` 11.27:1, `text-muted` 6.69:1, and with the new values `text-subtle` 4.59:1 (rule 4.5:1) and the `Other` bar 3.12:1 (rule 3:1). The full table, also on `surface-default`, `surface-popover` and `surface-sunken`, is in `theme-tokens`; none falls below its rule.

## Capabilities

### Modified Capabilities

- `theme-tokens`: `surface-hover` token and rule, contrast on it, the interim definitions and overrides (ADDED).
- `design-system-docs`: what the Storybook checks assert, the story documents and the roles line (ADDED).
- `bar-chart` (`BarRow`), `data-table` (`TableHeaderCell`, `DataTable`), `widget-inspector` (`Tabs`), `filter-controls` (`FilterTrigger`, `FilterPopover`, `A single choice is a Select with a Menu`, `Select-only combobox semantics`), `form-components` (`The native select`, `Options with trailing text and a check`, `Combobox and ComboboxMenu`, `Options with a description line`), `alert-components` (`DayPicker and DayToggle`, `The list rows`): `surface-sunken` on hover, focus or active becomes `surface-hover`; every scenario keeps its name.

## Impact

`packages/design-system/src/styles/pending-tokens.css` (new) and its import in `styles.css`, a test that fails when the export catches up, the 13 stylesheets of `packages/design-system/src/styles` named in `theme-tokens`, comments in `Combobox.tsx` and `alerts.css`, design-system tests that read these rules, `packages/storybook` stories (`AlertRow`, `DayPicker`), `docs/design-system.md`, `CHANGELOG.md`. The tester updates `packages/storybook/test/tester-storybook-checks.test.ts`. No component API, no behaviour and no light-theme pixel changes.
