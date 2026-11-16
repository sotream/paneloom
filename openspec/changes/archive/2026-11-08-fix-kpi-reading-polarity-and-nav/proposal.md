## Why

The designer reviewed the running app and a generation run and found three things that do not match what was agreed:

- A KPI can show the wrong number. When the model's query returns the months newest first, the card takes the last row as the current value, which is then the oldest month: the card showed 469,324 and "-4.6 %" for a month that was 491,819 and +4.8 %.
- The change under the KPI value is always grey, because the widget carries no polarity. For revenue a rise is good and should read as favourable.
- Every link in the main navigation is painted in the accent colour. The accent is for focus, selection, the active control and progress, so only the active tab should carry it.

## What Changes

- A KPI reads its rows in time order. When the widget's query has a dimension with a time bucket, the rows are sorted by that dimension, oldest first, before the card takes `current`, `previous` and the sparkline series. Without a time dimension the rows keep the order the query returned.
- `KpiCard` gets an optional prop `polarity`: `higher_is_better`, `lower_is_better` or `neutral` (the design-system `Polarity`). When it is not set the change stays neutral, as today. The frontend passes it to the design-system card.
- Links in the main navigation are neutral (default text colour); the active tab keeps its accent fill. Links in running text keep `accent-text`.

## Capabilities

### Modified Capabilities

- `frontend-components`: KPI row order, polarity pass-through, neutral navigation links.
- `kpi-card`: the optional `polarity` prop.

## Impact

- `packages/catalog` (`kpiCardProps`, the generated schema, a fixture), `packages/frontend` (`src/canvas/widgets.tsx`, `src/ui/ui.css`), tests, `docs/catalog.md`, `docs/ui.md`, `CHANGELOG.md`.
- The prompt: see the design. The model only sets `polarity` after a prompt change that passes the measured rule in `docs/model.md`.

## Out of scope

- Teaching the model to set `polarity` (needs the measured eval, which needs the owner's key).
- A heuristic that guesses polarity from the name of the measure.
- Sorting rows for charts and tables.
