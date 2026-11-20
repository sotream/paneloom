## Why

The designer decided that a widget's height depends on its rows only, never on the column count. Today it does not hold. At 12 columns a 6×4 widget is 336 px (four rows and three gutters). At 6 and 1 columns the grid sets `minHeight` to `calc(var(--layout-row-unit) * h)`, so the same widget is 288 px, with no gutters. When the inspector opens and the canvas drops to 6 columns, a BarChart changes from its top 6 to top 4 with Other, and the Other number changes just when the person opened the panel to check it.

The owner approved this change on 2026-11-20.

## What Changes

`canvas` (`MODIFIED`, whole requirement "Grid placement"):
- The breakpoints are the canvas width 960 and 600, the same as `gridColumns` and `widget-inspector` "Grid by canvas width". The living text of 1024 and 640 px is stale and goes.
- A widget's height is `h × --layout-row-unit + (h − 1) × --layout-gutter` in every column mode. A 6×4 is 336 px at 12, 6 and 1 columns. Column count changes only width.

Code: in `packages/frontend/src/canvas/index.tsx`, the 6- and 1-column `minHeight` includes the gutters. Rows and widgets still grow to fit their content.

Tests: the implementer's tests in `packages/frontend/test/canvas.test.tsx` pin the new `minHeight`. The tester writes black-box tests from this spec.

## Capabilities

### Modified Capabilities

- `canvas`: "Grid placement" (whole).
