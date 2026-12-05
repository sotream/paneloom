## 1. Token

- [x] 1.1 Create `packages/design-system/src/styles/pending-tokens.css` (copied by `scripts/copy-styles.mjs`, imported last in `styles.css`) with the interim comment, `--color-surface-hover` in `:root` (`var(--color-surface-sunken)`), and in both dark blocks `--color-surface-hover: #2D2E32`, `--color-text-subtle: #99968F`, `--data-series-other: #7B7975`. Do not touch `packages/catalog/tokens/export`. Check the token CSS loads before it in the frontend and Storybook; the drift tests accept `--color-surface-hover`.
- [x] 1.2 Test next to `packages/design-system/test/contrast.test.ts` for "Contrast on the hover fill" (both themes, effective values: export plus the two dark overrides; also `text-subtle` and `data-series-other` on `surface-default`, `surface-popover`, `surface-sunken`), and the test "The export arrives" that fails and names `pending-tokens.css` when the export defines `surface-hover` or its dark `text-subtle` / `data-series-other` stop being `#94918A` / `#767470`. Check the override wins in both dark blocks.
- [x] 1.3 Dark `border-control` `#77787E` (#804): add `--color-border-control` to both dark blocks of `pending-tokens.css`, assert it >= 3:1 on `surface-hover` in both themes, extend "The export arrives", CHANGELOG, docs.

## 2. Selectors

- [x] 2.1 Move every selector listed in `theme-tokens` to `var(--color-surface-hover)`: `controls.css`, `menu.css`, `filter.css`, `combobox.css`, `form.css` (option rule only), `inspector.css`, `date-filter.css`, `alerts.css`, `run-history.css`, `data-table.css`, `bar-chart.css`, `activity.css`, `chat.css`. Leave every recessed use.
- [x] 2.2 Update the comments that say `surface-sunken` for a hover or focus fill (`Combobox.tsx`, `alerts.css`).
- [x] 2.3 Add the CSS-parsing test "No state selector uses surface-sunken" and update the tests that assert `surface-sunken` on a hover or focus rule (`controls`, `menu`, `form` option rule, `data-table`, `bar-chart`).

## 3. Stories and docs

- [x] 3.1 `AlertRow` and `DayPicker` stories: description and forced-hover style use `surface-hover`.
- [x] 3.2 `docs/design-system.md`: one line in "Interaction" and the note that the token and the two dark values are interim in `pending-tokens.css`; `CHANGELOG.md`.
- [ ] 3.3 Tester: update `packages/storybook/test/tester-storybook-checks.test.ts` to the "Hover and focus are shown and documented as surface-hover" requirement.

## 4. Check

- [x] 4.1 Run the design-system, catalog and storybook suites and the browser suites with `A11Y_BROWSER`; look at the light theme (no change) and the dark theme (rows lift, also inside a menu).
