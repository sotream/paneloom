Spec first, then the code in its own commit, with no AI attribution. The tester group is black-box and written from the spec only. Archive after this PR is merged.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks and the delta of `canvas` "Grid placement" (whole)

## 2. Frontend (implementer)

- [x] 2.1 `packages/frontend/src/canvas/index.tsx` `placement`: the 6- and 1-column `minHeight` is `calc(var(--layout-row-unit) * h + var(--layout-gutter) * (h - 1))`; the 12-column placement and `gridAutoRows` are unchanged
- [x] 2.2 `packages/frontend/test/canvas.test.tsx` "grid placement": `minHeight` of a widget with `h` 4 at 800 px and at 400 px is the formula above; the 12-column case keeps `gridRow` `1 / span 4`

## 3. Tests by the tester (black-box, from the spec only)

- [x] 3.1 Browser, the dashboard at 1280, 880 and 500 px wide (canvas widths 1040, 880 and 500 with the panel closed): a 6×4 widget is 336 px high in 12, 6 and 1 columns
- [x] 3.2 Browser, the inspector open at 1440 px: the canvas is 6 columns, and a 6×4 BarChart with 12 categories shows the same top rows and Other as with the inspector closed
- [ ] 3.3 Storybook: `Frame` 6×4 is 336 px high

## 4. Checks

- [x] 4.1 `pnpm check` is green (through `heavy.sh`)
- [x] 4.2 Storybook layout suite passes (`layout/run.ts`)
