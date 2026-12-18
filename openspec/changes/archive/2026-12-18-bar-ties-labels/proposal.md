## Why

Issue #1146 (https://github.com/sotream/paneloom/issues/1146), found on the dashboard "Rows by metric": 15 categories, every value 1. The chart cut the 15 at a tie in database order and the note "Top 6 of 15 categories" suggested the 6 matter; on a full-width widget the label column stayed 112 px with about 1000 px empty and five labels truncated to the same text; after "Show all" the table note read "5 of 15 rows" with 6 rows visible and "All 15 rows" at the bottom with the same rows on screen.

## What Changes

- Other stays the last bar at its true length. The note of a summable bar chart adds the share the shown categories make of the total ("Top 6 of 15 categories · 40% of total"), computed by code from the query result.
- Ties at the cut-off are ordered by category, A to Z. The note says "· 9 more tied at 1"; when every value is equal it reads "15 categories, all at 1".
- The `BarRow` label column is 30% of the chart width, at least 112 px, at most 240 px (supersedes the fixed 112 px of 8 Nov). A truncated label shows its full text in a tooltip on hover and on focus.
- The note of a `DataTable` describes the data: "15 rows" whatever the scroll, the height or how the table opened; "N of M rows" only when the query returned fewer rows than exist. No viewport counter; the note no longer switches while the person scrolls.
- The old note text "; the rest summed as Other" is dropped (open point 1 in design.md). Long requirements are split to stay under 500 characters; their old content is kept in the pieces.

## Impact

- Specs: `bar-chart` (MODIFIED BarRow, Folding into Other; ADDED label column, row box, row hover, note), `frontend-components` (MODIFIED three requirements, ADDED four), `data-table` (MODIFIED "A table that scrolls shows that it does"), `number-formats` (ADDED share of a total).
- Code: `packages/design-system/src/bars.ts`, `BarChart.tsx`, `DataTable.tsx`, `styles/bar-chart.css`; `packages/frontend/src/canvas/data-widgets.ts`, `widgets.tsx`; tests and stories.
- No new API, no model involvement. The "N of M" total needs a count the run result does not carry (open point 8).
