## Decisions

Designer decisions, issue https://github.com/sotream/paneloom/issues/818 (all three confirmed):

- **Decision:** the axis caption uses the ISO code ("USD") for every currency, also for symbol currencies. **Why:** it matches the bar values ("UAH 147K") and stays one rule. **Rejected:** the "$" symbol for symbol currencies.
- **Decision:** the currency caption sits on its own 16 px row under the legend, and the plot is 16 px shorter. **Why:** her answer is "Yes" to the offered layout. **Rejected:** the caption inline with the legend or the axis with the plot unchanged.
- **Decision:** on bars the exact value shows in a tooltip on the value only when it was shortened, as on KPI cards; one folded category reads "Other (1)". **Why:** as on KPI cards. **Rejected:** an always-on tooltip; "Other" without the count for a single folded category.

Engineering decisions:

- One formatter, in the frontend next to `formatValue` (it already holds unit, currency and decimals). The design system gets finished strings; `LineChart` gets the caption text as a separate prop. `kpiShort` keeps its own one-decimal short form for narrow KPI cards (a different rule: 1 decimal, from 1,000).
- Whole numbers from 1,000 to 9,999 ("UAH 1,634") as the designer wrote; compact from 10,000. 3 significant digits everywhere, rounding half away from zero, a value that rounds up into the next unit moves to it (never "1,000K").
- The axis shows the magnitude without currency; the caption is the widget's `unit`, else the source's ISO code (also for symbol currencies: "USD", not "$", since the ticks carry no symbol). Bars keep the symbol or code in front of each value as the full format does.
- The caption row is 16 px, narrows the plot's height and sits under the legend row. The plot's left edge is `max(40, 8 + widest tick label)`, the width estimated from the axis font as the X label boxes are (no DOM measuring).
- The bar value reserve is 64 px or the widest value label by the same kind of estimate; the label column stays 112 px since "Other (n)" fits it.
- The exact value on a bar is a `Tooltip` on the value, only when the text was shortened (the KPI rule), and in the row's accessible text. The line chart's tooltip, live region and hidden table already carry the full value.
- Bar labels no longer share a fraction rule (3 significant digits make it moot); the "Show all" table keeps the one-decision full-number rule.

## Risks

- Two distinct ticks could in theory collapse to one label at 3 digits; the line ticks are round numbers (1, 2, 2.5, 5 times a power of ten), so they cannot.
