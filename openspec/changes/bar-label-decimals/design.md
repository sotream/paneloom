# Design

## Context

`barChartModel` (`canvas/data-widgets.ts`) formats each row with `formatCompact`, which keeps at most 3 significant digits per value, so 424 has none and 29.9 has one. `exact` (tooltip and accessible name) is already set whenever the label differs from the full value.

## Goals / Non-Goals

Goal: one precision for the bar labels of one chart. Not touched: line axis ticks, KPI cards, table columns, the "Show all" table.

## Decisions

### Decimals on one chart (designer, [#1262](https://github.com/sotream/paneloom/issues/1262), item 7)

Decision
- All value labels of one chart have the same number of decimals: 30, not 29.9. The exact value stays in the tooltip and in the table view.
- If rounding makes a non-zero value 0 or makes two different neighbours look equal, the whole chart gets one more decimal.

Why
- Mixed precision makes the smallest bar look measured in another way.

Rejected: none given.

### Engineering

- K, M and B labels keep 3 significant digits. Applying the rule to them would read "€1.34M" as "€1M" and contradict the approved "UAH 147K, UAH 90.2K" examples. See Open Questions.
- "Two different neighbours": adjacent bars in shown order whose current compact labels differ. So float noise (29.900000001 and 29.9) never adds decimals, and the loop ends at the decimals the labels have today.
- "One more decimal" is repeated while the condition still holds (0.004 needs three).
- One function in `format.ts` takes the chart's values and returns the decimals; `formatCompact` gets an optional `decimals` used only below 1,000. No second formatter.

## Open Questions

- Should abbreviated labels follow the rule too? A person sees "€1.34M, €890". Options: keep 3 significant digits on K/M/B (default), or give every label the same decimals ("€1M, €890").
