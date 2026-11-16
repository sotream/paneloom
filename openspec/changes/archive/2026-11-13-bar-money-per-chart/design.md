## Context

`barChartModel` formats every value label with `formatValue(v, yFormat, { currency, fraction: "auto" })`, which decides the digits per value (digits only under 1,000). The same call formats the measure column of the "Show all" table (`allRowsModel`). A table currency column already uses one format for the whole column (`fraction` `"full"` or `"none"`, from `hasFraction`).

## Decisions

1. **One format per chart.** For a value in the source's currency, the chart's `fraction` is decided once: `"none"` when the largest absolute value among the chart's labels is 1,000 or more, otherwise `"full"` (the currency's own digits). Every label is formatted with that one value. The values that decide are the labels the chart shows: the rows shown (the top N, or every row in natural order) and the "Other" row with its sum. Rows folded into "Other" do not decide on their own, because they are not shown.
2. **"Show all" follows the same rule.** The "Show all" table of a bar chart formats its measure column with one `fraction` decided over every fetched row's measure value (the table shows every fetched row, so those are its labels). The chart and its table can therefore differ when the folded "Other" sum or a hidden row changes the largest value; each is consistent in itself.
3. **`decimals` wins.** An explicit `decimals` sets exactly that many digits whatever the chart's `fraction` (the formatter's precedence is unchanged; a bar chart has no `decimals` prop today).
4. **No currency, a `unit` or another format.** Unchanged: the plain number, `<unit> <number>`, `number` and `percent`.
5. **The KPI tooltip rule** (stated as the designer gave it): the exact-value tooltip appears only when the shown number is rounded. Today that is only a currency value from 1,000 up shown without its fraction digits; a value that is not rounded has no tooltip and no extra tab stop. No change to the code.
6. **Tests.** A chart with 1,344,500 and 890.4 reads "€1,344,500" and "€890" (rounded, no digits); a chart with 890.4 and 12 reads "€890.40" and "€12.00"; the "Other" row's sum decides when it is the largest; negative values count by absolute value; exactly 1,000 decides "none"; natural order uses every row; "Show all" decides over every fetched row; no currency and `decimals` unchanged.

## Risks / Trade-offs

- A small label in a chart that also holds a large one loses its cents ("€890" beside "€1,344,500"), the cost of one format per chart.
- A chart and its "Show all" table can differ when rows were folded into "Other".
