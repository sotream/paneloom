## Why

The designer finished the line chart in Figma (file `W4Mo7g2KGL29K7iuzp0V5u`, "PTD-Components", right of BarChart: the component set `LineChart` 314:2585 with `labels` none / legend / end, `threshold`, `size` 6x4 / 4x3; the parts `ChartTooltip`, `ChartTooltipSeries`, `LegendItem`, `ChartThreshold`; light and dark frames). The design system has no `LineChart` yet, and the app still draws its own (`packages/frontend/src/charts/Charts.tsx`: plain SVG, ISO dates on the axis, a "Show as table" toggle, five series colours and dash patterns, no tooltip). The design also changes how a partial first or last period is drawn, what the tooltip shows, how many series a line chart may have and how its series are named.

## What Changes

- **Design system:** a `LineChart` body component and its parts (`ChartTooltip`, `LegendItem`/legend, end labels, `ChartThreshold`), light and dark, tokens only, with stories and tests. It fills its container (the frontend gives it the measured width and height), draws at most 4 series in `data-series-1` to `data-series-4`, and has the sizes 6x4 (568 × 252) and 4x3 (360 × 164).
- **Partial bucket:** the segment into the first or last period the data does not fully cover is dashed 4 / 3, its point is hollow (8 px, 2 px stroke in the series colour, `surface-default` fill), no other points are drawn, the tooltip on it says "Partial week · data until 25 Mar" ("data from 12 Jan" for the first period). The code decides from the data bounds, never the model.
- **Tooltip:** a 1 px `text-subtle` crosshair and a card in the Tooltip's container style (two columns: names with a swatch left, values right; min 200 px; width by content; an optional note), 8 px from the crosshair, never over the hovered points, inside the plot; keyboard: the plot is one tab stop, arrows move between points.
- **Threshold:** hatch and wash above the line, a 1 px dashed 3 / 2 line with a label ("Target 24 h"), breaching points as a 9 px dot in `data-semantic-threshold` with a 2 px ring. **Design-system only**: no `props.threshold` in the dashboard contract (see the design for why).
- **Labels:** none for one series, a legend (above the plot) or end labels (the plot 84 px narrower) for two to four; the frontend picks by series count and width. 4x3 draws one series.
- **Axes:** dates as "12 Jan", not ISO; the outer X labels pinned to the plot edges, the others centred on their point; 4x3 has two ticks per axis.
- **Series colours:** `data-series-4` and `data-series-5` swap values in the palette; that arrives with the designer's next token export (nothing is hand-edited). The renderer draws at most 4 series.
- **Run result:** `partialBuckets` also carries the data's first and last day (`from`, `until`) so the tooltip and the note can say "data until 25 Mar"; the extra aggregate that finds them already exists.
- **Frontend:** `LineChart` renders the design-system component with a `DataNote`; the own chart, its colours/dashes and its legend go; the visible "Show as table" toggle stays as it is today (an existing feature; its placement in the new design is a question for the designer), and the design-system chart adds a visually hidden table as its own text alternative.

## Capabilities

### New Capabilities

- `line-chart`: the design-system line chart and its parts.

### Modified Capabilities

- `frontend-components` (see `swap-frontend-charts-and-table`): the line chart is the design-system component; labels rule; series cap; dates; the "Show as table" toggle stays.
- `widget-run` (see `empty-results-and-data-notes`): `partialBuckets` gains `from` and `until`.
- `data-notes` (see `empty-results-and-data-notes`): the partial note's wording and dates.

## Impact

- `packages/design-system` (new `LineChart` and parts, `src/styles/line-chart.css`, geometry and placement helpers, stories in `packages/storybook`, tests), `docs/design-system.md`.
- `packages/frontend` (`src/charts/Charts.tsx` line chart removed, `src/canvas/widgets.tsx`, a measuring hook, `src/canvas/data-notes.ts`, `messages.ts`, `types.ts`, tests), `docs/ui.md`.
- `packages/backend` (`src/api/run-extras.ts`: two more fields), `docs/api.md`.
- `packages/catalog/tokens/export/data.{light,dark}.json`: replaced by the designer's next export (series 4 and 5); no code change.
- `CHANGELOG.md`.
- No change to the dashboard contract, the prompt, the catalog description or the evals; no billed run.

## Out of scope

- A `threshold` prop in the dashboard contract and any UI to set it (a later change, once a source for it exists).
- Context lines (`series-context`) and the min–max band ("Not in MVP" in the design).
- An area variant: the design has none; `variant: "area"` stays accepted and has no visual effect until the designer delivers one.
- More than 4 series, "Other" folding for a line chart, small multiples.
- Pan, zoom, brushing, clicking a point.
