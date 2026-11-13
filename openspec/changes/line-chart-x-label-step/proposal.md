## Why

`line-chart-redesign` says the X labels of a `LineChart` are "thinned to the largest step at which no two boxes overlap". That is the wrong way round: the largest step would always keep only the first and last label. The design (and the implementation in `@paneloom/design-system`, `xLabelPlan`) uses the smallest step at which no two 64 px label boxes overlap, which shows as many labels as fit.

## What Changes

- The sentence in the `LineChart plot, axes and lines` requirement of `line-chart` reads "thinned to the smallest step at which no two 64 px boxes overlap, the first and the last always shown". Nothing else changes.

## Capabilities

### Modified Capabilities

- `line-chart` (see `line-chart-redesign`): the label thinning rule.

## Impact

- Spec text only; the code already does this (`packages/design-system/src/line-chart.ts`, tests in `test/line-chart-rules.test.ts`).
