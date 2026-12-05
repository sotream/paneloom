## Why

Designer issue #847: on a dashboard card with a Filter and several rows the thumbnail has an empty band at the top, and the value bars of one-row KPI cells hang below their cells over the chart below. `thumbnailCells` skips a Filter but still counts its row, and `kpi()` puts the value bar at a fixed place that is lower than a one-row cell in a tall layout.

## What Changes

- Rows that no drawn widget covers close up; Filters are not drawn, so a Filter's row closes unless a drawn widget shares it.
- Every glyph fits in its cell. A `KpiCard` has three states by cell height: full, tight paddings, value-only. No bar ends closer than 4 px to the cell's bottom edge.
- A test and a Storybook story with a tall layout showing all three KPI states.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: "Layout thumbnail" gains the closing rule and the fit rule; all four existing scenarios kept, eight added.

## Impact

- `packages/design-system/src/layout-thumbnail.ts` (and `LayoutThumbnail.tsx` if the glyph shape needs it), its tests, `packages/storybook/stories/LayoutThumbnail.stories.tsx`, `CHANGELOG.md`.
- No dependency on the canvas change for empty rows (#843); the rule is stated on its own. No prompt text change, no billed run, no data-source access.
