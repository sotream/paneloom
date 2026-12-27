# Tasks

## 1. Format

- [x] 1.1 In `packages/frontend/src/charts/format.ts` add `labelDecimals(values, format)`: over the values whose compact label has no K, M or B (for `percent`, the value times 100), return the smallest d from 0 up at which no non-zero value rounds to 0 and no adjacent pair with different current labels reads equal. Skip missing and non-finite values.
- [x] 1.2 Give `formatCompact` an optional `decimals` that pads and rounds (half away from zero) the values under 1,000, percent included; a value that rounds to 1,000 keeps today's "1,000". `formatCompact` without it is unchanged.
- [x] 1.3 Tests in `packages/frontend/test/format-compact.test.ts`: the four scenarios of the delta, negatives, currency with and without `unit`, percent, a chart with K labels.

## 2. Chart

- [x] 2.1 In `packages/frontend/src/canvas/data-widgets.ts` `barChartModel`, compute the decimals once over the rows actually shown (the "Other" row included) and use them in `fmt`, including the "all at" and "tied at" notes. Keep `exact` as it is.
- [x] 2.2 Test that a row labelled "30" for 29.9 carries `exact: "29.9"` and that the "Show all" table is unchanged.

## 3. Check

- [x] 3.1 Run the `verify` skill, including `pnpm -r typecheck`; update old expectations of bar labels in frontend tests.
