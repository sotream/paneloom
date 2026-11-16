## Context

`LineChart` colours series with `--pl-series: var(--data-series-N)`, `N` = position + 1. The designer's rule: with a threshold, slot 2 is skipped.

## Decisions

1. A pure rule `seriesSlot(index, hasThreshold)` in `line-chart.ts`: `[1, 2, 3, 4]` without a threshold, `[1, 3, 4, 5]` with one. `LineChart`, `LegendItem`, `ChartTooltip` already take a slot number, so they only receive the mapped one.
2. "Has a threshold" means the prop is given and the chart is drawn at 6x4 or 4x3 alike; it is the prop, not a breach, that decides. A chart whose threshold sits outside the data still skips slot 2, so the colours do not change when the data does.
3. The threshold is drawn for every series count the chart draws (1 to 4, one at 4x3). A point of any series strictly on the bad side gets the 9 px dot with the ring, in `data-semantic-threshold`, over that series' line.
4. Tooltip notes: one series keeps "Above target 24 h"; with several series, one note per breaching series reads "<series name>: above target 24 h" ("below" when `bad` is `below`). Flagged for the designer: the wording of the several-series note is mine.
5. The token files are replaced with the new values; nothing in the component names a colour, so no CSS changes. The drift test needs `series-5` in its fixture tokens (`packages/design-system/test/helpers.ts`).

## Risks / Trade-offs

- Slot 5 is never used without a threshold, and slot 2 never with one; both are in the tokens either way.
- A saved dashboard cannot contain a threshold (the contract has none), so no existing chart changes colour except the swap of 4 and 5 for charts with four lines.

## Open questions

- The wording of the several-series breach note (decision 4).
