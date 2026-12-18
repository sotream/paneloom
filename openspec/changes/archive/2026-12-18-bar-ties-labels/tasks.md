Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Open points of `design.md` are answered by the owner before code; use the recommended answer for any left open.

## 1. Design system

- [x] 1.1 `packages/design-system/src/bars.ts`: `foldOther` breaks equal values by a tie key (the category text, `Intl.Collator("en", { numeric: true })`), still not changing the input. Items take an optional `tie?: string`; without it the `category` is used.
- [x] 1.2 `packages/design-system/src/styles/bar-chart.css`: `.pl-bar-row__label { width: clamp(112px, 30%, 240px) }`; no other width number.
- [x] 1.3 `packages/design-system/src/BarChart.tsx`: the label tooltip and tab stop only while the label is truncated (box measured, `ResizeObserver`; reuse `Tooltip` with `anchor`); hover and focus both show it.
- [x] 1.4 `packages/design-system/src/DataTable.tsx`: remove `moreSummary` and the note switching; keep the scroll region, fade and hidden-columns suffix.
- [x] 1.5 `packages/storybook/stories/BarChart.stories.tsx` and `DataTable.stories.tsx`: a wide chart with long labels, a tie, and a scrolling table whose note stays.

## 2. Frontend

- [x] 2.1 `packages/frontend/src/canvas/data-widgets.ts` `barChartModel`: pass the label as the tie key to `foldOther`; write the note by "The note of a bar chart" (share through one helper with the percent rule of `number-formats`, ties, all-equal); drop "; the rest summed as Other".
- [x] 2.2 `packages/frontend/src/canvas/data-widgets.ts` `tableModel` and `allRowsModel`: the summary is "{n} rows" (+ sort text), or "First {rowCount} rows" when `truncated`; remove `partial`.
- [x] 2.3 `packages/frontend/src/canvas/widgets.tsx` (lines about 84 and 129): stop passing `moreSummary`.

## 3. Checks

- [x] 3.1 `pnpm -r typecheck`
- [x] 3.2 `pnpm lint`
- [x] 3.3 `pnpm --filter @paneloom/design-system test` and `pnpm --filter @paneloom/frontend test`, with the existing tests that quote "of n rows", "All n rows" and "the rest summed as Other" updated (`packages/design-system/test/bar-chart.test.tsx`, `scroll-area.test.tsx`, `tester-alerts-review-448.test.tsx`, `packages/frontend/test/canvas.test.tsx`).

## 4. Tester (black box, from the spec only)

- [ ] 4.1 Unit tests for "Folding into Other" (tie order, numeric names, input unchanged) and "A share of a total" (40%, <1%, 99%, 100%).
- [ ] 4.2 Tests for "The note of a bar chart": share, tie, all equal, not summable, tie only inside the kept; and that "Other" is last and longest at its true length.
- [ ] 4.3 Browser tests (`A11Y_BROWSER`, they skip silently otherwise) for "The label column": 300, 600 and 1000 px widths give 112, 180 and 240 px; a long label shows its tooltip on hover and on focus; a short one has no tab stop.
- [ ] 4.4 Tests for "The note of a table" and the modified "A table that scrolls shows that it does": "15 rows" at the default height, after "Show all", after the header toggle and at every scroll position; "First 10,000 rows" for a truncated result.
