## Decisions

1. **Year.** `LineChart` takes `xYears?: readonly number[]` (one per point) next to `xLabels` (no year). The plan picks the smallest step at which the shown labels do not overlap, where a label's width includes the year (" 2026") when it is the first shown label or its year differs from the previous shown label's. The frontend gives `xYears` only when the points cross a year and the bucket is `day`, `week`, `month` or `quarter` (a `year` bucket's label is the year already). The tooltip header keeps today's rule (the year when the range crosses one; a month always has it).
2. **Partial note.** `partialNote` writes the range with an en dash "3 Jan – 25 Mar" (the year after each date when the data crosses a year, as today). Without dates it stays "First and last weeks are partial".
3. **area.** Stays in the schema (older dashboards). Nothing draws an area; no change to the contract or the prompt.
4. **Several series at h ≤ 3.** A catalog rule beside the layout rules: LineChart with `query.measures.length > 1` and `layout.h <= 3` is `layout_too_small` at `<widget>/layout`, `expected { minW, minH: 4 }`, `received { w, h }`. I chose `h <= 3` (not only 4x3) because the renderer's small size is derived from the height alone; a 12x3 chart would otherwise draw one series. Needs the designer or the owner to confirm. The existing repair text for `layout_too_small` is what the model gets. The catalog description for the prompt gains one sentence ("a LineChart with several measures needs at least 4 rows"), which changes the prompt text but not the reason threshold.
5. **Saved dashboards.** Validation runs on a model description and on an edit of a widget, so an old dashboard with such a chart is not rejected on load; it is rejected only if that widget is validated again (an edit through the model or the Edit tab) until it gets a taller layout. The renderer stays defensive: the small size draws the first series and says "Showing 1 of N series".
6. **Table toggle.** `WidgetShell` takes `tableToggle?: { pressed: boolean; onClick: () => void; label: string }` and renders an `IconButton` (neutral table glyph from the icon set the shell already uses; provisional) between Show query and Edit, with `aria-pressed`. The "table or chart" state moves from `LineChart` into the canvas frame (view state per widget, not saved, reset when the widget's component changes). The table view and its `ChartTable` stay.
7. **Y scale** (the designer's rule). The top is the nearest of 1, 2, 2.5, 5 times a power of ten that is not below the largest value, at both sizes (47 gives 50). At the large size the step count adapts: four equal steps when the step is itself in that set, else five (a top of 1, 2, 2.5, 5 times a power of ten gives 4 × 0.25, 4 × 0.5, 5 × 0.5, 5 × 1 times that power); 47 gives 0, 10, 20, 30, 40, 50. Data with a negative minimum keep today's rule. 80 is not a round top by this rule: the next is 100, in steps of 25.

## Risks / Trade-offs

- A tighter model rule may raise the repair rate for LineChart with several measures; the eval cases show it.
- Year labels can make a step one larger when a year-change label is shown.

## Open questions

- None: decision 4 (`h <= 3`) and decision 7 are confirmed.
