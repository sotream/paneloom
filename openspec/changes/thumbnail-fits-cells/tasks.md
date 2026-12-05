Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, delta (spec only)

## 2. Implementation

- [x] 2.1 `packages/design-system/src/layout-thumbnail.ts`: close rows no drawn widget covers (Filters dropped first), scale by the remaining rows; unit tests (Filter alone in a row, Filter beside a KPI, an older gap, no gap leaves cells unchanged)
- [x] 2.2 `kpi()`: three states (full >= 40, tight 28..40, value-only < 28) with the 4 px bottom margin; other glyphs fit their cell; unit tests at each threshold
- [x] 2.3 Test: a layout with a Filter row and many rows draws every glyph inside its cell, no bar closer than 4 px to the bottom edge, no empty band
- [x] 2.4 Story `Tall` in `packages/storybook/stories/LayoutThumbnail.stories.tsx`: a Filter row and one-row KPI cells among many rows, showing all three KPI states
- [x] 2.5 `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Browser test: the #847 steps (Sales overview card): no band at the top, every bar inside its cell; the `Tall` story shows full, tight and value-only KPI cells; run the browser suites with A11Y_BROWSER set
