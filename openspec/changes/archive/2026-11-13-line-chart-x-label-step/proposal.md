## Why

`line-chart-redesign` says the X labels of a `LineChart` are "thinned to the largest step at which no two boxes overlap". That is the wrong way round: the largest step would always keep only the first and last label. The design (and the implementation in `@paneloom/design-system`, `xLabelPlan`) uses the smallest step at which no two 64 px label boxes overlap, which shows as many labels as fit.

## What Changes

- **The small size is the 4x3 layout, not a body height.** `frontend-components` said a body shorter than 200 px is 4x3. On the real canvas the body of a 6x4 widget is about 150 px (the shell's header and padding, the "Show as table" toggle and the notes take the rest of the design's 252 px), so every chart drew one series with two ticks per axis. The small size is now a widget of at most three rows (`layout.h <= 3`), or a body under 110 px that cannot hold the ticks.
- The sentence in the `LineChart plot, axes and lines` requirement of `line-chart` reads "thinned to the smallest step at which no two label boxes overlap, the first and the last always shown", where a label's box is its estimated text width plus an 8 px gap (at least 64 px): a label with a year is about 72 px wide and collided in a 64 px box.

## Capabilities

### Modified Capabilities

- `line-chart` (see `line-chart-redesign`): the label thinning rule.
- `frontend-components` (see `line-chart-redesign`): what the small size is.

## Impact

- Spec text, and the frontend's small-size rule (`packages/frontend/src/canvas/line-model.ts`, `line-chart.tsx`); the label thinning code already does this (`packages/design-system/src/line-chart.ts`, tests in `test/line-chart-rules.test.ts`).
