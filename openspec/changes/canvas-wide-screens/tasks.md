## 1. Rows

- [x] 1.1 `packages/catalog/src/rows.ts` `rowLines`: per line, use the proportional widths if every widget has `minWidthPx`, else equal widths (and equal `w` values, which the canvas uses as flex grow) if every widget has it, else try the next `k`. Unit tests: `[8,4]` charts at 652 px is one line 318/318; `[3,9]` at 800 px one line; 4 KPI cards at 760 px still two lines.

## 2. Page width

- [x] 2.1 `packages/frontend/src/ui/ui.css`: `.screen--canvas` `max-width: 1920px; margin-inline: 0`; `packages/frontend/src/canvas/canvas.css`: move the push padding and its transitions (reduced motion too) to `.dash-page` as in `design.md`.
- [x] 2.2 `packages/frontend/src/chat/model.ts`: drop `SCREEN_MAX` from `pushFrom` and fix its comment.

## 3. Check

- [x] 3.1 `packages/storybook/layout/run.ts` (`Math.min(1400, ...)`): 1920. Check 3440 px with the inspector open and closed (same widget widths) and 1440 px (1052 and 652).
- [x] 3.2 `docs/ui.md` canvas width and rows. Run the `verify` skill, including the tester suites for rows and the inspector.
