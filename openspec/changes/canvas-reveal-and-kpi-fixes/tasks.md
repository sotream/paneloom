## 1. KPI row width

- [ ] 1.1 `packages/catalog/src/rows.ts`, `mergeLayout`, the "sizes asked for" loop: do not record `want.w` for a new `KpiCard` whose row has more than one widget, all `KpiCard`. Add the three scenarios of `layout-rules` to `packages/catalog/test/rows.test.ts`.

## 2. KPI note

- [ ] 2.1 `packages/design-system/src/styles/kpi-card.css`: `.pl-kpi__row` wraps with row gap 0; `.pl-delta` in it does not shrink or clip; the line's anchor grows, with flex basis `calc(var(--typography-caption-font-size) * 8.5)`, text at the right. Keep the badge rules and the meter row.
- [ ] 2.2 Story for a narrow card with a comparison and a long note (light and dark); check in a browser at 210 px and 160 px high that nothing is clipped.

## 3. Scroll and wash

- [ ] 3.1 `packages/frontend/src/screens/Dashboard.tsx`: flag whether `window` scrolled while `conv.turn` was true; pass it with `washed` to `DashboardCanvas` (`onRecord`).
- [ ] 3.2 `packages/frontend/src/canvas/index.tsx`: once per `washed` object, after the widgets are in the DOM, unless the flag is set, `scrollIntoView({ block: "nearest" })` the topmost changed card (layout row, then col), else the filter bar; `behavior` `auto` under reduced motion. `scroll-margin-top` in `ui/ui.css`.
- [ ] 3.3 `canvas/motion.ts` and the widget in `canvas/index.tsx`: `useHighlight` is ready only when the widget has data, is at least half in view, and the Ask AI sheet is closed.
- [ ] 3.4 Tests in `packages/frontend/test`: scroll target, no scroll after a manual scroll, no scroll for undo, focus stays, wash held until in view.

## 4. Check

- [ ] 4.1 Update `docs/ui.md` (canvas after an answer). Run the `verify` skill.
