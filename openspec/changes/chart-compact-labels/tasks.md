Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [ ] 2.1 `packages/frontend/src/charts/format.ts`: the compact formatter (pure, reuses the currency handling of `formatValue`); unit tests for the scenarios of "Compact format of chart labels"
- [ ] 2.2 `packages/design-system`: `LineChart` takes `yCaption`, draws the caption row and the `plotLeft` from the widest tick; `BarChart` value reserve, value tooltip when shortened, exact accessible text; `foldOther` "Other (M)"; stories
- [ ] 2.3 Frontend widgets: pass the compact `formatY`, the caption text and the compact bar values; the "Show all" table, the table view and KPI cards stay full
- [ ] 2.4 `docs/design-system.md` (also the `data-series-other` wording), `docs/ui.md`, `CHANGELOG.md`; update the tests that read "Other · N categories" and the old axis labels
- [ ] 2.5 `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Black-box tests for the formatter, the line caption and plot left edge, the bar reserve, the "Other (n)" row and the exact-value tooltip
