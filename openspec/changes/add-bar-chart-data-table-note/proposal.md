## Why

The designer delivered `BarChart` (with its row `BarRow`), `DataTable` (with `TableHeaderCell` and `TableCell`) and `DataNote` in Figma (2026-11-08, file PTD-Components, nodes 227:608, 227:607, 235:1337, 231:856, 231:876, 228:737). They are the second and third catalog bodies of a `WidgetShell` after `KpiCard`, and they close three defects seen in the running app: vertical bars with raw dates on the axis, raw ISO dates and field names in the table, and a table or chart that silently drops rows without saying so.

## What Changes

- **`BarChart`**: a horizontal chart of one series, one `BarRow` per category, the largest first, `Other` last. The bar length is computed from the values, never given.
- **`BarRow`**: category label, a 1 px category axis, the bar and the value at the bar end. Kinds `default` and `other`.
- **`DataTable`**: a header row of `TableHeaderCell` and body rows of `TableCell`, columns shown by size and priority, sortable headers, a `DataNote` that is always shown.
- **`DataNote`**: one line that says what the data component did with the data (folded, cut, sorted) and at most one action to see the rest.
- Plain data in, like `KpiCard`: the components receive rows that are already sorted, folded and formatted. Sorting, folding into `Other`, formatting and choosing visible rows and columns are pure helper functions exported next to the components and tested, so the renderer (group 6) only maps a query result to them.
- One stylesheet per component, token variables only; icons from `lucide-react` (`ArrowUp`, `ArrowDown`, `TriangleAlert`); the drift test grows by the names these parts use.

## Capabilities

### New Capabilities

- `bar-chart`: BarChart and BarRow.
- `data-table`: DataTable, TableHeaderCell and TableCell.
- `data-note`: DataNote.

### Modified Capabilities

None.

## Impact

- `packages/design-system` (components, CSS, helpers, tests), `docs/design-system.md`, `CHANGELOG.md`.
- No catalog change and no app change. The catalog contract the designer describes (BarChart: `orientation`, `category {field, order}`, `value {field, format, summable}`; DataTable: `columns [{field, label, type, priority, polarity?}]`, `sort`, `threshold`) is a separate spec; the frontend swap is a separate change.

## Out of scope

- Vertical bars, grouped or stacked series, negative values (the designer lists them as later variants).
- The catalog contract, the prompt, and the frontend swap.
- Column resize, row hover, zebra rows and row selection (the design has none).
