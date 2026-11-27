## Why

Issue #543 (designer decision of 21 Nov, revised on 26 Nov): a control whose icon does not react, next to controls whose icons do, reads as broken. Sets 1 and 2 gave 31 icons a hover gesture; set 3 covers the rest of the icons that sit inside a control, and revises two earlier rules:

- State toggles (theme toggle, password eye, the header's table toggle) get a hover gesture too, besides the change animation on press. Before: "no hover gesture".
- The header's table toggle shows the action, not the state: "Show as table" with `table-2`, "Show as chart" with the chart icon of the widget (`chart-column` for a `BarChart`, `chart-line` for a `LineChart`). It has no pressed state and no `accent-wash` any more (revises 14 Nov), and the two icons morph into each other on press.
- `accent-wash` in the widget header marks the open inspector tab (Show query on Query, Edit on Edit, the bell on Alerts), and nothing else. Today Show query never gets it: `.pl-icon-button` has the wash for `aria-pressed` only. The Engineer's decision on #543: the three buttons are disclosures, so `aria-expanded` and `aria-controls` (not `aria-pressed`); `aria-pressed` stays for real toggles.

The designer's correction of the `table-2` gesture: the icon has one horizontal line, so "rows appear one after another" cannot work. The grid lines redraw one after another, the header line first, then the vertical line.

## What Changes

- Hover gestures for every icon in the #543 list (`plug-zap`, `play`, `pause`, `upload`, `link`, `x`, `chevron-left`, `chevron-right`, `arrow-up`, `arrow-up-narrow-wide` and its mirror, `table-2`, `database`, `file-text`, `layout-grid`, `mail`, `webhook`, `check`, `pin-filled`), with the rules of sets 1 and 2. `icon-motion.css`, the icon components, their tests and stories.
- The toggle rule: a hover gesture for the icon shown now, never a preview of the press, and none for the icon that a press has just brought in while the pointer or focus is still on the button. Theme toggle (sun rays turn slightly, the moon rocks) and the password eye (the eye blinks), whose press animations stay.
- `WidgetShell` `tableToggle`: `{ table, chart, onClick }`; the shell writes the label and tooltip; the new `TableChartIcon` morphs between the table and the chart state; no `aria-pressed`, no wash. `chart-column` and `chart-line` get their hover gestures.
- The three inspector buttons: `aria-expanded` + `aria-controls`; `accent-wash` on `[aria-expanded="true"]` for `.pl-icon-button`; `editPressed` becomes `editExpanded`, `AlertBell` `pressed` becomes `expanded`; `InspectorPanel` carries the id they point at.
- Storybook (`Motion / Icon gestures`, `WidgetShell`), `docs/design-system.md`, `CHANGELOG.md`, tests.

## Capabilities

### Modified Capabilities

- `controls`: `IconButton`, `ShowQuery`; new requirements for the set 3 gestures, the toggle rule, the `quiet` rule and `TableChartIcon`.
- `form-components`: the `PasswordField` requirement (the eye is one `eye` with a slash, a blink on hover, and `aria-pressed`, which the requirement wrongly said it did not have).
- `sign-in-page`: the "Field behaviour" requirement (the eye's icon is no longer a cross-fade).
- `app-navigation`: the theme toggle.
- `widget-shell`: Selection, Accessible header parts, Table toggle in the header.
- `canvas`: a new requirement for what the canvas passes to the shell.
- `frontend-components`: the "Show all" requirement (the header button is not pressed any more).
- `widget-inspector`: Selection and modes (the opener).
- `alert-components`: `AlertBell`.

## Impact

`packages/design-system` (`icons.tsx`, `IconButton.tsx`, `AlertBell.tsx`, `WidgetShell.tsx`, `InspectorPanel.tsx`, `PasswordField.tsx`, a new `TableChartIcon.tsx`, `styles/icon-motion.css`, `controls.css`, `form.css`, `widget-shell.css`) and its tests; `packages/storybook` stories; `packages/frontend` only the props that change (`canvas/index.tsx`, `topbar.tsx`) and the tests that read `aria-pressed` on Edit, the bell and the table toggle; `docs/design-system.md`, `CHANGELOG.md`.

Breaking inside the monorepo, with the frontend as the only caller: `WidgetShellProps.editPressed` is renamed `editExpanded`, `AlertBellProps.pressed` is renamed `expanded`, `tableToggle` changes shape (`pressed` and `label` go).
