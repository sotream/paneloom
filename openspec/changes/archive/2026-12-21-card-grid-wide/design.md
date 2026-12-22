## Context

Issue: https://github.com/sotream/paneloom/issues/1190 (the designer's card; her decision is the approved decision). Its text, verbatim:

**Problem.** Both pages keep the card grid inside 1200 px, so on 1440+ screens the grid sits at three columns and leaves empty space on the right.

**Decision.**
- Card minimum width 320 px; cards stretch to fill the row, then another column is added.
- Maximum 5 columns.
- The row above the content stays left-aligned on the 40 px axis (decision of 16 Dec), so the primary action stays easy to find.
- Tables and forms keep the 960 / 720 frame; this change is about the two card grids only.

**Why.** The 1200 px limit of 16 Dec was about keeping a stable left axis and a readable frame for tables. For cards it only wastes the width of wide screens. A column cap keeps the eye from travelling far along a row on ultra-wide screens.

**Rejected.**
- Keep three columns on 2560: too much empty space.
- No column cap: rows get too long to scan.

## Code read (main at 21578bc0)

- `packages/design-system/src/styles/app-shell.css:14`: `.pl-card-grid { grid-template-columns: repeat(auto-fill, minmax(min(var(--pl-card-min), 100%), 1fr)); gap: var(--space-6) }`; `--pl-card-min: 320px`; `.pl-card-grid--dashboards` sets `column-gap: space-7`, `row-gap: space-8`. So 320 px, stretching and the one-column shrink already exist; there is no column cap.
- `packages/frontend/src/ui/ui.css:41`: `.screen--page { max-width: calc(var(--layout-max-page) + 2 * var(--layout-page-inset)); margin-inline: 0; padding: space-7 inset space-6 }`. `width="page"` is also used by Settings, Monitoring (`Alerts`), `SourceOverview` and `NotFound`, which must keep it. Dashboards (`Dashboards.tsx:131`) and Sources (`Sources.tsx:236`) pass it too.
- `ui.css:46`: an empty page (`.screen--list:has(> .pl-empty)`) already has `max-width: none`, centred between the insets.
- `--layout-page-inset` (`app-shell.css:21-23`): 16 px below 640, 24 px from 640, 40 px from 1024. The toolbar row (`.screen-toolbar`) is a left-aligned flex row inside the screen; it has no width of its own.

## Decisions

### 1. The frame of the two pages

**Decision.** A new `Screen` width, `wide`, for Dashboards and Sources: the padding of `page` (`space-7` above, `layout-page-inset` at both sides, `space-6` below), `max-width: none`, `margin-inline: 0`. `page` stays for the rest. The frame is the window minus two insets; the right inset is as wide as the left.

**Why.** The designer wants the grid to use the width; the left axis (40 px) must not move. A separate width keeps Monitoring, Settings and the source page exactly as they are ("Page widths", 1200 on the source page). `max-width: none` is what the empty page already does, so there is one idea, not two.

**Rejected.** (a) Raising `--layout-max-page`: it is the source page's 1200 and a designer's measure. (b) Centring the wide frame: contradicts the 16 Dec left axis. (c) Putting the width on the grid only and leaving the frame at 1200: the toolbar row would be inside a narrower box than the grid, and "Add source" and the search would still sit on the axis, but the grid would stick out of its parent.

### 2. The columns and the cap

**Decision.** The grid is CSS grid with `auto-fill`. The column minimum is the larger of 320 px and a fifth of the row after the four gaps, with one pixel taken off so that rounding cannot give four columns where five fit; below 320 px of room the one column shrinks to the room, as it does now:

```css
.pl-card-grid {
  --pl-card-gap: var(--space-6);
  --pl-card-columns-max: 5;
  column-gap: var(--pl-card-gap);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(var(--pl-card-min),
    calc((100% - (var(--pl-card-columns-max) - 1) * var(--pl-card-gap)) / var(--pl-card-columns-max) - 1px))), 1fr));
}
.pl-card-grid--dashboards { --pl-card-gap: var(--space-7); row-gap: var(--space-8); }
```

(The exact text is the implementer's; the rule is the behaviour in the delta.) The number of columns is `min(5, floor((room + gap) / (320 + gap)))`; the cards share the room equally.

**Why.** It is one rule on the existing selector, so the Storybook grid and both pages stay the same code. A wide window gets a minimum of a fifth of the row, so a sixth column never fits; the cap is derived from the gap, and the Dashboards gap (32) and the Sources gap (24) each give their own. The cards stretch to the full row, as the designer decided ("cards stretch to fill the row").

**Rejected.** (a) A `max-width` on the grid (`6 × 320 + 5 × gap - 1`): the row would stop short of the right inset at 2560 and leave a ragged empty strip, with a magic number that moves when the gap moves. (b) `repeat(5, 1fr)` with container queries at each step: five rules for what one does. (c) JS measuring: no.

### 3. The gap

**Decision.** Reuse what exists: `space-7` (32 px) between columns and `space-8` (48 px) between rows on Dashboards, `space-6` (24 px) both ways on Sources. No new token.

**Why.** The designer's #1190 does not touch the gap; the 18 Nov decisions give it the reason (the name and meta line under a Dashboards thumbnail).

### 4. Page padding on wide screens

**Decision.** Unchanged: `layout-page-inset` at both sides (40 px from 1024), `space-7` above, `space-6` below. No extra padding at any width.

### 5. The row above the content, the empty states, narrow windows

**Decision.**
- The toolbar row (search, Source, count, Sort; "Add source", count) keeps its flex row from the inset line. It does not stretch and is not moved by the wider frame.
- The empty page ("Build your first dashboard", "Add your data", "No sources yet") is unchanged: centred between the insets, as `app-navigation` "The empty state is centred in its block" already says for a 1920 px window.
- "No dashboards found" (a search with no hits, under the toolbar row) is the same `EmptyState` in the same block: centred between the insets, now in the wide frame. The loading line and the error Notice stay left-aligned.
- Below 320 px plus two insets (352 px) the grid is one column that shrinks to its room (the `min(100%, ...)` already there); no horizontal scroll.

**Why.** The decisions of 16 Dec keep the row and the axis; the empty states already follow the insets, not 1200 px. Nothing else needs a new rule.

## Arithmetic

Room `R` = window - 2 × inset (40 px from 1024 px, so `R` = window - 80). Columns `n = min(5, floor((R + g) / (320 + g)))`, card width `(R - (n - 1) × g) / n`. The window is the viewport width without a classic scrollbar (overlay or hidden scrollbars; a 15 px bar would give 3 at 1440 on Sources).

| window | R | Dashboards, g = 32 | cards | Sources, g = 24 | cards |
|---|---|---|---|---|---|
| 1024 | 944 | floor(976 / 352) = 2 | 456 | floor(968 / 344) = 2 | 460 |
| 1280 | 1200 | floor(1232 / 352) = 3 | 378.67 | floor(1224 / 344) = 3 | 384 |
| 1440 | 1360 | floor(1392 / 352) = 3 | 432 | floor(1384 / 344) = 4 | 322 |
| 1920 | 1840 | floor(1872 / 352) = 5 | 342.4 | floor(1864 / 344) = 5 | 348.8 |
| 2560 | 2480 | floor(2512 / 352) = 7, capped 5 | 470.4 | floor(2504 / 344) = 7, capped 5 | 476.8 |

Checks: 1440 Dashboards, four columns need 4 × 320 + 3 × 32 = 1376 > 1360. 1440 Sources: 4 × 320 + 3 × 24 = 1352 ≤ 1360. Four columns start at a window of 1456 (Dashboards) and 1432 (Sources); the pages differ in the bands 712 to 719 (inset 24 px), 1088 to 1103, 1432 to 1455 and 1776 to 1807 px (the second, third, fourth and fifth column start 8, 16, 24 and 32 px of window sooner on Sources). Narrower: 800 px (inset 24, R 752): 2 columns on both; 600 px (R 552): 1; 640 px (R 592): 1; 1023 px (R 975): 2.

The `LayoutThumbnail` text "(384 × 240 at three columns in a 1200 page)" in `app-navigation` stays true as the Sources card at a 1280 px window and as the Storybook story, which is still 1200 px wide; it is not rewritten.

## Replaced sentences

- `app-shell`, "Page frame and grid": "and be at most 1200 px of content wide (`layout-max-page`; Monitoring and Settings: 960, ...)"; "The cards SHALL sit in a grid whose columns are at least 320 px wide, the same columns on both pages; the gap differs."; "(three columns of about 378.7 px at 1200 px, two at 800, one at 600)"; "In a window wider than the page the space stays at the right; the page is not centred."; the scenarios "Three columns", "Three columns on Dashboards", "Three columns on Sources", "A wide window", "Narrower", "The cap".
- `app-navigation`, "Page inset": "Dashboards, Sources and the source page are at most `layout-max-page` (1200 px) wide"; the scenario "Left-aligned".
- `app-navigation`, "Page widths": "Dashboards, Sources and the source page SHALL keep 1200 px."

## Open questions for the designer

1. **Different counts.** The gaps differ, so the pages do not always have the same column count: 1440 px gives 3 on Dashboards and 4 on Sources (and the bands above). Is that fine, or should both pages use one gap for the count?
2. **Above 2560.** Cards stretch to the full row, so at 3840 px a card is about 740 px wide (the thumbnail 740 × 460). Do you want a maximum card width or a frame maximum above 2560, or is that fine?
3. **The right edge.** The grid now ends at the right inset (40 px, the same as the left). Is that the edge you want on wide screens?
