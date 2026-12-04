## Why

Issue #818: on a UAH dashboard the chart labels are cut off. The line chart's Y axis loses the first letter of "UAH 100,000" (the plot starts at a fixed `PLOT_LEFT = 40`), the bar chart's values read "UAH 147,…" (the value reserve is 64 px) and the folded row reads "Other · 4 categori…" (the 112 px label column). The designer decided (27 Nov, extended to bars): compact labels with at most 3 significant digits, the currency once above the line axis, and "Other (n)".

## What Changes

- One compact formatter (K, M, B, at most 3 significant digits, whole numbers from 1,000 to 9,999) writes the Y ticks of `LineChart` and the values of `BarChart`. It extends the existing `formatValue` module; the KPI card and the table view keep full numbers.
- `LineChart`: ticks have no currency; the currency code is drawn once above the axis as a caption (`text-muted`, left-aligned with the tick labels); the plot's left edge follows the widest tick label (40 px at least).
- `BarChart`: values are compact with the currency; the value reserve is 64 px or the widest value label; the exact value is in a tooltip on the value and in the accessible text.
- The folded row reads "Other (n)". The note under the chart is unchanged.
- Fixes a spec drift: the bar-chart spec named `data-series-context` for the `other` row; the code and `docs/design-system.md` use `data-series-other`.
- Replaces the bar-label fraction rules of `number-formats` ("A bar chart's labels share one format" and the bar part of the fraction-digits requirement) and the line axis rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `line-chart`: one modified requirement ("LineChart plot, axes and lines", all scenarios kept) and one added ("Compact Y ticks and the currency caption").
- `bar-chart`: modified "BarRow", "Bar length from the values", "Folding into Other" (all scenarios kept; one scenario added).
- `number-formats`: modified "Currency values use the source's currency", "Fraction digits of money by size, and one format per table column", "A bar chart's labels share one format" (all scenarios kept); added "Compact format of chart labels".

## Impact

- `packages/frontend/src/charts/format.ts` (compact formatter), the chart widgets that pass `formatY` and the bar values (and the currency caption); `packages/design-system` (`LineChart` `yCaption` and `plotLeft`, `BarChart` value reserve and value tooltip, `bars.ts` "Other (M)"); stories; `docs/design-system.md`, `docs/ui.md`, `CHANGELOG.md`.
- Existing tests that read "Other · 9 categories" and "UAH 100,000" axis labels change with the spec.
- No prompt text change, no billed run, no migration. Read-only toward user data sources.
