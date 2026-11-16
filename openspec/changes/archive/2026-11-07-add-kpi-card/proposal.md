## Why

The designer delivered `KpiCard` with its parts `Delta`, `Sparkline` and `ThresholdMeter` in Figma (2026-11-07). It is the first catalog component of group 5 and the body of a `WidgetShell` in the ready state. Every token it uses exists in the export, in both themes: `data-semantic-favourable`, `-unfavourable`, `-neutral`, `-threshold`, `size-icon`, and the text styles `kpi-xl` and `kpi-m` (with `-0.02em` and `-0.01em` letter spacing and proportional figures).

## What Changes

- **`KpiCard`**: one big value, and under it either a change row (`Delta`, with an optional note) or a `ThresholdMeter`, never both. The default form also shows a `Sparkline`; the compact form does not.
- **`Delta`**: the change against the previous period, computed by the component from `current`, `previous` and `polarity`: direction, colour and text. No previous period shows "No comparison".
- **`Sparkline`**: the shape of the series, neutral only, with gaps where data is missing.
- **`ThresholdMeter`**: a bar with a limit marker; it shows the result (above or below) in words and in colour only when the limit is crossed.
- One stylesheet file for the four parts, token variables only; icons from `lucide-react` (`ArrowUp`, `ArrowDown`, `ArrowRight`, `TriangleAlert`).
- The drift test and its neutral fixture grow by the names these parts use.

## Capabilities

### New Capabilities

- `kpi-card`: KpiCard, Delta, Sparkline, ThresholdMeter.

### Modified Capabilities

None.

## Impact

- `packages/design-system` (components, CSS, tests), `docs/design-system.md`, `CHANGELOG.md`.
- No catalog change: the component takes plain data. Mapping the catalog's `KpiCard` props and a query result to it is the renderer's job (group 6).

## Out of scope

- `LineChart`, `BarChart`, `DataTable` (which will reuse `Delta` with `showComparison` false), `Filter`.
- Adding `polarity` and a threshold to the catalog's `KpiCard` props. They are not there today, so the model cannot set them; that is a change of the dashboard description and needs the owner (see design, open question 4).
- Choosing the previous period from a query result: the caller passes `previous`.
- Committing anything from the designer's Figma file; tests use neutral values.
