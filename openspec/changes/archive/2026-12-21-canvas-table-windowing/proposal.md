## Why

A canvas table with a large result is slow: 10,000 rows × 8 columns take 1.4–1.7 s to render and 1.7–2.0 s to re-sort, because every row is drawn (designer and owner, #1204; #1189 left this open). `content-visibility` was tried and changed nothing, so it was removed. The designer decided to draw only the rows in view.

## What Changes

- `data-table` (`ADDED`): "A canvas table draws only the rows in view" (fixed 32 px rows, spacer rows, overscan, one scroll area), "Accessibility of a windowed table" (`aria-rowcount`, `aria-rowindex`, focusable scroll area, the keys), "The 100 ms budget" (10,000 × 8, render and sort).
- `data-table` (`MODIFIED`): "Column widths" (the width of the longest value of the whole result, header included, 72 to 280 px, computed once per result, from string length), "Rows and columns that fit" (columns are hidden by the new widths), "A canvas table always scrolls" (windowed).
- `page-table-widths` (`MODIFIED`): "Widget tables are out of scope" (the widget table now follows the same 280 px rule, truncating instead of wrapping).
- `frontend-components` (`MODIFIED`): "Table sort and rows that fit" (a sort changes the order, not the widths; no row is drawn that is not near the view).

Not changed: the "N rows" note and the notes block, "Show all" (already gone), the sticky header, the row look and hover, the sort order rules, page tables (View data, Activity, Alerts, Reports), the backend and the row limit of 10,000.

## Impact

`packages/design-system` (`DataTable.tsx`, `table.ts`, `styles/data-table.css`, one hook file), `packages/frontend` (`canvas/widgets.tsx`, the model that formats rows), Storybook stories. No new dependency. Read-only toward the source; no request changes.
