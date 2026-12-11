## Why

The designer's issue #1024: after "Show all" a widget table shows 6 rows while its note says "All 13 rows", and nothing shows that the rest is reached by scrolling inside the widget (no scrollbar, no edge cue), so the table looks cut.

## What Changes

- A shared design-system `ScrollArea`: thin scrollbar in its own track, a soft bottom fade only while more follows, nothing when the content fits.
- The widget table (after "Show all", and the table view of a chart) scrolls in it; the note reads "6 of 13 rows" until the end is in view, then "All 13 rows".
- The SQL block of the Query tab is drawn through the same `ScrollArea`; its behaviour (frame, wrap, "Query text" region) is unchanged.
- Replaces the note "{n} of {n} rows" after "Show all" and the plain `overflow: auto` wrapper.

## Impact

- `packages/design-system` (`ScrollArea`, `DataTable`), `packages/frontend` (widget table, query tab), Storybook (DataTable page), docs/design-system.md, tests.
