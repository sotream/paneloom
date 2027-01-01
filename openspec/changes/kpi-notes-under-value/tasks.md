## 1. Design system

- [ ] 1.1 `packages/design-system/src/KpiCard.tsx`, `styles/kpi-card.css`: the note under the change with the two-line limit, the button and the `Popover`; remove `KpiLine` and its styles, `note`, `footnote` and `lowConfidenceHint`. Notes come as an ordered list that marks the rows-left-out group and the low-confidence note. The row's `overflow: clip` must not cut the focus ring or the 24 px target.
- [ ] 1.2 `ThresholdMeter.tsx`: the button at the end of the row in place of `line`, one line of note, the limit text that gives way.
- [ ] 1.3 `styles/finding.css`: the popover's border, 248 px width and scroll for this use; the popover of `MergedMarker` unchanged.
- [ ] 1.4 `WidgetShell.tsx`, `styles/widget-shell.css`: body paddings of a KPI 2 rows high. Other widgets and the KPI's loading, empty and error states unchanged.
- [ ] 1.5 The 48 px limit of the inline sparkline.
- [ ] 1.6 Unit tests in `test/kpi-card.test.tsx`; stories for the six cases of 1141:20799, a meter and a 160 px wide card; `docs/design-system.md`.

## 2. Canvas

- [ ] 2.1 `packages/frontend/src/canvas/data-notes.ts`: the order and the group of a KPI's notes, without the limit of two. Charts and tables unchanged. Unit tests for each pair of neighbours in the order, and for `avg` and `sum`.
- [ ] 2.2 `canvas/widgets.tsx`, `index.tsx`: pass the notes and the reason (`storedAssumptions`, else today's sentence); a press in the popover does not select the widget.
- [ ] 2.3 Update `kpi-unusual-note.test.tsx`, `canvas.test.tsx`; `docs/ui.md` (notes of a KPI).

## 3. Check

- [ ] 3.1 `packages/storybook/layout/run.ts`: the `kpi-low` checks read the note and the button, and that two lines fit 160 px.
- [ ] 3.2 `pnpm -r typecheck`, then the `verify` skill.
- [ ] 3.3 Compare with Figma 1141:20799 and 1141:21264 in the running app, at 160, 207, 248 and 336 px wide.
- [ ] 3.4 Tester suites with a browser: update `tester-widget-content-fit-ui`, which asserts the one line; add the button, the popover by keyboard and the order.
