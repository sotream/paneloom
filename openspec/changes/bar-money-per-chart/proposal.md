## Why

`choices-copy-and-money-format` (merged) gave a bar chart's value labels the KPI rule per label, so one chart could read "€1,344,500" next to "€890.40". The designer answered its open question: a bar chart uses one format for the whole chart, like a table column. She also confirmed when the KPI's exact-value tooltip appears.

## What Changes

- **Bar labels use one format for the whole chart.** The largest absolute value decides: if it is 1,000 or more, no label in the chart shows fraction digits; otherwise all labels show the currency's fraction digits. "Show all" and its table follow the same per-chart rule. A widget's `decimals` still wins (a bar chart has none today, so this only keeps the rule of the formatter).
- **The KPI tooltip rule, in her words:** the exact-value tooltip appears only when the shown number is rounded (today only a currency value from 1,000 up). No change in behaviour.
- This replaces the "per label" decision of `choices-copy-and-money-format` for bar charts only; that change is not edited. No prompt change.

## Capabilities

### Modified Capabilities

- `number-formats` (see `choices-copy-and-money-format`): the bar chart rule and the statement of the KPI tooltip rule.

## Impact

- `packages/frontend/src/canvas/data-widgets.ts` (`barChartModel`, `allRowsModel`), its tests, `docs/ui.md`, `CHANGELOG.md`.

## Out of scope

- The KPI card, the table column and the line axis rules (unchanged); K/M abbreviations.
