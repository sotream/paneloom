## 1. Design system: gestures

- [x] 1.1 `icon-motion.css`: the set 3 keyframes and rules (decision 2), each with its reduced-motion rule and the `:not([data-quiet])` guard; the comment at the top says the toggles have a hover gesture and a press animation
- [x] 1.2 Icon components: the gesture class on `PlugZapIcon`, `PlayIcon`, `PauseIcon`, `UploadIcon`, `LinkIcon`, `CloseIcon`, `ChevronLeftIcon`, `ChevronRightIcon`, `ArrowUpIcon`, `SortAscIcon`, `SortDescIcon`, `DatabaseIcon`, `FileTextIcon`, `LayoutGridIcon`, `MailIcon`, `WebhookIcon`, `PinFilledIcon`, `CheckIcon` (`gesture`), `MoonIcon`, `SunIcon`, `EyeIcon`; the `table-2`, `chart-column` and `chart-line` icons as exported components (`Table2Icon`, `ChartColumnIcon`, `ChartLineIcon`)
- [x] 1.3 `IconButton`: `quietAfterPress`; a disclosure button passes `aria-expanded` and `aria-controls` directly (no `expanded`/`controls` props); `data-quiet` set on click and cleared on pointer enter and leave and on blur
- [x] 1.4 The theme toggle (frontend `topbar.tsx` passes `quietAfterPress`) and the eye: hover gestures; the eye is one `eye` with a drawn slash

## 2. Design system: the table toggle and the inspector buttons

- [x] 2.1 `TableChartIcon` (parts, states, morph, reduced motion), `tableToggle` `{ table, chart, onClick }`, label and tooltip by state, no `aria-pressed`
- [x] 2.2 `.pl-icon-button[aria-expanded="true"]` wash; `AlertBell` `expanded`; `WidgetShell` `editExpanded` and `inspectorId`; `InspectorPanel` `id`, `INSPECTOR_PANEL_ID`; `ShowQuery` `controls`

## 3. Frontend (only the props that change)

- [x] 3.1 `canvas/index.tsx`: `tableToggle` with the chart type, `editExpanded`, the bell's `expanded`, `inspectorId`; `topbar.tsx`: `quietAfterPress`; the tests that read `aria-pressed` on Edit, the bell and the table toggle

## 4. Stories, docs, tests

- [x] 4.1 Storybook: `Motion / Icon gestures` with every set 3 icon, the theme toggle and the eye; `WidgetShell` stories with `LineChart` and `BarChart` bodies showing the toggle in both states and an inspector tab open
- [x] 4.2 `docs/design-system.md` (the motion table, the toggle rule, `tableToggle`, the inspector buttons), `CHANGELOG.md`
- [x] 4.3 Tests: labels and icons of the toggle by state and chart type, no `aria-pressed` on it, `aria-expanded` and `aria-controls` and the wash on the three inspector buttons, no hover gesture right after a press, the rest state of `TableChartIcon` against the Lucide icons, `motion.test.ts` green
- [x] 4.4 `pnpm check` (lint, typecheck, tests)
