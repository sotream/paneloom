## Why

`DataTable` gives every column a fixed width by its content type (text 200, number 100, and so on). Rendered in Storybook it shows two defects: in a widget 8 columns wide the last column (Renewal) is cut off, and in a widget 4 columns wide the Change column touches the edge and the note under the table is cut. The designer's Figma examples use different widths for the same type (text 200, 160 and 120), so no width per type can match them. The designer proposed a rule (2026-11-08) that does, and agreed that the grey `muted` cell should go because the contract has no way to say which column is secondary.

## What Changes

- **Column widths are computed from the content and the width the table has**, by one pure function `columnWidths`:
  - number, currency, percent, date and delta columns take the width of their content, 72 to 120 px;
  - text columns share the remaining width, the first text column getting twice the share of each other, each at least 120 px;
  - what does not fit is hidden from the lowest priority, as now, and the note says "N columns hidden";
  - when few columns are shown, the text columns stretch to fill the width.
- **The `muted` cell type is removed** from `DataTable` and `TableCell`.
- `visibleColumns` and the fixed `COLUMN_WIDTH` table are replaced by `columnWidths`.
- When no `width` is given the table measures its own container.

## Capabilities

### Modified Capabilities

- `data-table`: column widths, the cell types, which columns fit.

## Impact

- `packages/design-system` (`table.ts`, `DataTable.tsx`, `data-table.css`, tests, the `muted` column type in the Storybook stories), `docs/design-system.md`, `CHANGELOG.md`.
- No catalog or app change: the app does not use `DataTable` yet.

## Out of scope

- The catalog contract (`priority`, a "secondary" flag for a column).
- Column resizing by the person.
