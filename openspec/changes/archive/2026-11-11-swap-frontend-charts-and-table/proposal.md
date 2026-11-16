## Why

The design system now has `BarChart`, `DataTable` and `DataNote`, and dashboard version 2 (`change-bar-chart-and-data-table-contract`) gives the widgets the props they need. The frontend still draws its own bar chart (`src/charts/Charts.tsx`, plain SVG with a "Show as table" toggle) and its own table (`DataTable` in `src/canvas/widgets.tsx`, with paging and raw field names as headers). The app therefore ignores `categoryOrder`, `summable`, `top`, the column `label`, `type`, `priority`, `previous`, `polarity`, `sort` and `threshold`: the contract exists but nothing reads it.

## What Changes

- The frontend `BarChart` widget renders the design-system `BarChart` with a `DataNote`: rows are folded or cut by `foldOther` from `categoryOrder`, `summable` and `top`, and formatted with `yFormat`.
- The frontend `DataTable` widget renders the design-system `DataTable`: cells are formatted by column type, a `delta` column gets `{ current, previous }` from its `previous` column, `threshold` marks cells, the rows that fit are computed with `visibleRowCount`, and the header buttons sort with `nextSort` and `sortRows`.
- The note under each is a `DataNote` that says what was folded, cut or sorted, and has "Show all" when rows are hidden.
- The sort a user picks is view state: it is not saved in the dashboard, not sent to the backend and not stored in the browser.
- The frontend's own bar chart, its table pager ("Previous page", "Next page") and the table toggle of the bar chart are removed. `LineChart` and its "Show as table" toggle stay as they are (no design-system line chart yet).

## Capabilities

### Modified Capabilities

- `frontend-components`: the bar chart and the table are design-system components, how props and rows map to them, the note, and the view-only sort.

## Impact

- `packages/frontend` (`src/canvas/widgets.tsx`, `src/canvas/index.tsx`, `src/charts/Charts.tsx`, a new pure module for the mapping, `src/canvas/canvas.css` for the table pager), tests (`test/canvas.test.tsx`, `test/charts.test.ts`, new mapping tests), `docs/ui.md`, `CHANGELOG.md`.
- `packages/design-system`, `packages/catalog` and the prompt do not change. No change to the API, the dashboard description or the data a widget shows.
- Visual check against Storybook and Figma is manual (tasks 4.1 and 4.2).

## Out of scope

- A design-system line chart and filter (not delivered); `LineChart` and `Filter` stay as they are.
- Vertical bars, several series, negative values (listed by the designer as later variants).
- Saving a sort or a "Show all" choice in the dashboard.
- Any change to the design-system components; a gap found here is reported to the designer, not patched in the frontend.
