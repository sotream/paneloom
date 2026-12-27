# Bar labels of one chart share one number of decimals

## Why

Issue #1262, item 7: "Average first response time by channel" shows 424, 413, 331, 225, 105 and then 29.9. Mixed precision makes the smallest bar look measured in another way. This is a change of the spec text, not a bug: "Compact format of chart labels" asks for each label's own digits.

## What Changes

- Bar labels without K, M or B share one number of decimals: 0, more only when a non-zero value would read 0 or two different neighbours would look equal.
- Tooltip, accessible name and "Show all" table keep the exact value. The note under the bars uses the same decimals.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `number-formats`: bar value labels.

## Impact

`packages/frontend/src/charts/format.ts`, `packages/frontend/src/canvas/data-widgets.ts` and their tests. No API, database, model prompt or design-system change.
