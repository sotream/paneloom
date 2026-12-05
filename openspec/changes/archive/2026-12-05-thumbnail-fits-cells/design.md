## Decisions

### Designer decisions (issue #847, https://github.com/sotream/paneloom/issues/847)

**Decision: rows that no drawn widget covers close up.** "Rows that no drawn widget covers close up, the same rule the canvas uses (every empty row closes at draw time, #836)."
Why: stated in the issue: `thumbnailCells` skips a Filter but still counts its rows, so the row it took stays empty and the other rows get lower because of it.
Rejected: none stated.

**Decision: a glyph always fits inside its cell.** "A glyph always fits inside its cell. In a low KPI cell the paddings shrink first; if the label and the value still don't fit, only the value bar is drawn, centred vertically. No bar ever ends closer than 4 px to the cell's bottom edge."
Why: stated in the issue: `kpi()` puts the value bar at `Math.max(18, ...)` with a height of 12, so it ends at 30; when the layout has many rows a one-row cell is lower than 30 and the bar runs out of it.
Rejected: none stated.

**Decision: a test.** "A layout with a Filter row and many rows draws every glyph inside its cell, with no empty band."
Why: stated in the issue: both faults appear only in such a layout (Filter plus many rows), which no test covers.
Rejected: none stated.

**Decision: a Storybook story.** "A Storybook story for LayoutThumbnail with a tall layout (a Filter row and one-row KPI cells among many rows), so all three KPI states can be checked by eye."
Why: stated in the issue: so the three KPI states can be checked by eye.
Rejected: none stated.

## Engineering decisions

- The thumbnail rule stands on its own: it does not depend on the canvas rule of #843 being merged. Same effect, separate code; the thumbnail does not import from the canvas.
- KPI thresholds, from the current geometry in `layout-thumbnail.ts` (label bar 4 high at `PAD` 10, value bar 12 high, 4 px between them, so the content is 20 px):
  - full: cell height >= 40 (label at 10, value at `max(18, min(32.67, h - 22))` as today, ends >= 10 from the bottom);
  - tight: 28 <= h < 40; padding `p = (h - 20) / 2` (4..10 px), the content centred, so the value ends exactly `p` >= 4 px from the bottom; 40 is where `p` reaches 10, so the states join without a jump;
  - value-only: h < 28; the label is dropped and the value bar is centred vertically with height `min(12, h - 8)` (so at least 4 px both sides); a cell lower than 10 px draws no bar.
- Other glyphs follow the same fit rule (nothing outside the cell, nothing ends within 4 px of the bottom); the implementation clamps the padding or drops what does not fit, as `bars` and `table` already do for rows. The tester checks every glyph in the story's layout.
