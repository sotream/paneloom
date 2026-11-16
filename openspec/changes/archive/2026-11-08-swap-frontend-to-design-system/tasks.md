## 1. Part 1: tokens in the repository

- [x] 1.1 Commit the current export under `packages/catalog/tokens/export/` with its README
- [x] 1.2 Frontend build generates the variables from it, both themes; remove the interim variables
- [x] 1.3 The design-system drift test and the font test run against the committed export
- [x] 1.4 Contrast test over the pairs the design system uses; `docs/ui.md`, `docs/design-system.md`, `.gitignore`, `CHANGELOG.md`

## 2. Part 2: components

- [ ] 2.1 Load the design-system stylesheet and fonts at the app root; remove `theme.css` and its test
- [ ] 2.2 `Button` and `LinkButton` use the design-system `Button`
- [x] 2.3 The widget frame is `WidgetShell` with its states; the KPI body is the design-system `KpiCard`
- [ ] 2.4 Frontend tests (keyboard, labels, states) pass unchanged in meaning; `docs/ui.md` updated

## 3. Closing

- [ ] 3.1 `pnpm check` passes and CI is green for each part
