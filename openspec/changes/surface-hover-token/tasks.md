## 1. Token

- [ ] 1.1 Take the designer's export with `color-surface-hover` into `packages/catalog/tokens/export/color.light.json` and `color.dark.json` whole; check the token build emits `--color-surface-hover` (light alias of `surface-sunken`, dark `#2D2E32` in both dark blocks); the drift tests know the token.
- [ ] 1.2 Add the contrast test of "Contrast on the hover fill" next to `packages/design-system/test/contrast.test.ts` (both themes, from the export).

## 2. Selectors

- [ ] 2.1 Move every selector listed in `theme-tokens` to `var(--color-surface-hover)`: `controls.css`, `menu.css`, `filter.css`, `combobox.css`, `form.css` (option rule only), `inspector.css`, `date-filter.css`, `alerts.css`, `run-history.css`, `data-table.css`, `bar-chart.css`, `activity.css`, `chat.css`. Leave every recessed use.
- [ ] 2.2 Update the comments that say `surface-sunken` for a hover or focus fill (`Combobox.tsx`, `alerts.css`).
- [ ] 2.3 Add the CSS-parsing test "No state selector uses surface-sunken" and update the tests that assert `surface-sunken` on a hover or focus rule (`controls`, `menu`, `form` option rule, `data-table`, `bar-chart`).

## 3. Stories and docs

- [ ] 3.1 `AlertRow` and `DayPicker` stories: description and forced-hover style use `surface-hover`.
- [ ] 3.2 `docs/design-system.md`: one line in "Interaction"; `CHANGELOG.md`.
- [ ] 3.3 Tester: update `packages/storybook/test/tester-storybook-checks.test.ts` to the "Hover and focus are shown and documented as surface-hover" requirement.

## 4. Check

- [ ] 4.1 Run the design-system, catalog and storybook suites and the browser suites with `A11Y_BROWSER`; look at the light theme (no change) and the dark theme (rows lift, also inside a menu).
